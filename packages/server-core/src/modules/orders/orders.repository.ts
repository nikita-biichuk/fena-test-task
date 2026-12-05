import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, gte, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import {
  isUuid,
  type AdminOrderListQuery,
  type Currency,
  type OrderPaymentStatus,
} from '@fena-test-task/shared';
import {
  containsPattern,
  dayRange,
  DatabaseService,
  startsWithPattern,
  withinLastDays,
} from '../../infrastructure/database';
import { orderLines, orders, type OrderLineRow, type OrderRow } from './orders.schema';

/** The number of items on an order: the sum of its line quantities, for the order lists. */
const ITEM_COUNT = sql<number>`(select coalesce(sum(l.quantity), 0)::int from order_lines l where l.order_id = orders.id)`;

/**
 * What an admin search text matches. A full order ID is an equality on the primary key, and the 8
 * character order number is a range of it (the first 8 hex digits of a UUID are its first bytes),
 * so the most common lookups use the index; neither can be part of an email in practice. Any
 * other text matches the start of the ID or part of the email on the order, by `ILIKE`.
 */
function searchMatch(search: string): SQL | undefined {
  if (isUuid(search)) return eq(orders.id, search.toLowerCase());
  if (/^[0-9a-f]{8}$/i.test(search)) {
    const head = search.toLowerCase();
    return and(
      gte(orders.id, `${head}-0000-0000-0000-000000000000`),
      lte(orders.id, `${head}-ffff-ffff-ffff-ffffffffffff`),
    );
  }
  return or(
    sql`${orders.id}::text ilike ${startsWithPattern(search)}`,
    sql`${orders.customerEmail} ilike ${containsPattern(search)}`,
  );
}

/** An order row with the database clock at the time it was read, for the countdown. */
export interface OrderWithClock {
  order: OrderRow;
  serverTime: Date;
}

/** A row of the order list. */
export interface OrderSummaryRow {
  id: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  expiresAt: Date;
}

/** A row of the admin orders list. */
export interface AdminOrderRow {
  id: string;
  customerId: string;
  customerEmail: string;
  paymentStatus: string;
  currency: string;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  paidAt: Date | null;
}

/** The order numbers behind the dashboard, for one window. */
export interface OrderDashboardRows {
  /** Orders created in the window, by status. */
  byStatus: Record<OrderPaymentStatus, number>;
  /** Orders paid in the window (also those refunded since), and how many of them are refunded. */
  paidInWindow: { paid: number; refunded: number };
  /** The total of the orders paid in the window, per currency, VAT included. */
  paidTotals: { currency: Currency; totalMinor: number }[];
}

/** Order queries. Uses the current transaction when there is one. */
@Injectable()
export class OrdersRepository {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Inserts an order. `expires_at` is the database clock plus `expiryMinutes`, the same clock
   * every expiry check and countdown reads.
   */
  async insertOrder(
    values: Omit<typeof orders.$inferInsert, 'expiresAt'>,
    expiryMinutes: number,
  ): Promise<OrderRow> {
    const [row] = await this.database.db
      .insert(orders)
      .values({ ...values, expiresAt: sql`now() + make_interval(mins => ${expiryMinutes})` })
      .returning();
    return row as OrderRow;
  }

  async insertLines(values: (typeof orderLines.$inferInsert)[]): Promise<OrderLineRow[]> {
    return this.database.db.insert(orderLines).values(values).returning();
  }

  async findById(id: string): Promise<OrderWithClock | undefined> {
    const [row] = await this.database.db
      .select({ order: orders, serverTime: sql<Date>`now()` })
      .from(orders)
      .where(eq(orders.id, id));
    return row ? { order: row.order, serverTime: new Date(row.serverTime) } : undefined;
  }

  findLines(orderId: string): Promise<OrderLineRow[]> {
    return this.database.db
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, orderId))
      .orderBy(asc(orderLines.position));
  }

  /** One page of the customer's orders, newest first. */
  listForCustomer(customerId: string, limit: number, offset: number): Promise<OrderSummaryRow[]> {
    return this.database.db
      .select({
        id: orders.id,
        paymentStatus: orders.paymentStatus,
        currency: orders.currency,
        totalMinor: orders.totalMinor,
        // Written with explicit table names: Drizzle leaves columns unqualified inside a subquery.
        itemCount: ITEM_COUNT,
        createdAt: orders.createdAt,
        expiresAt: orders.expiresAt,
      })
      .from(orders)
      .where(eq(orders.customerId, customerId))
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(limit)
      .offset(offset);
  }

  /** The database clock, the one `expires_at` is set and judged by. */
  async databaseNow(): Promise<Date> {
    const result = await this.database.db.execute<{ now: Date }>(sql`select now() as now`);
    return new Date((result.rows[0] as { now: Date }).now);
  }

  /**
   * Locks the order row (`FOR UPDATE`) until the transaction ends, whatever its status. Paying
   * takes this lock first and keeps it through the provider call, so the expiry, whose guarded
   * update needs the same row, waits for the payment to finish and then finds the order paid.
   */
  async lockById(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .for('update');
    return row;
  }

  /** Replaces the hash of the private link token, for a replayed placement (the first token was never stored in clear). */
  async replaceAccessTokenHash(id: string, accessTokenHash: string): Promise<void> {
    await this.database.db.update(orders).set({ accessTokenHash }).where(eq(orders.id, id));
  }

  /** `pending` to `paid`. A guarded update, so it changes nothing unless the order is still pending. */
  async markPaid(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'paid', paidAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, 'pending')))
      .returning();
    return row;
  }

  /** `paid` to `refunded`. A guarded update, so it changes nothing unless the order is still paid. */
  async markRefunded(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'refunded', updatedAt: sql`now()` })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, 'paid')))
      .returning();
    return row;
  }

  /**
   * `pending` to `expired`, only when the deadline has passed by the database clock (read at the
   * moment of the update, not at the start of the transaction, so an order that was waiting on a
   * lock is judged by the time it really got it). A guarded update: if a payment holds the row
   * lock it waits, then finds the order paid and changes nothing.
   */
  async markExpired(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'expired', updatedAt: sql`now()` })
      .where(
        and(
          eq(orders.id, id),
          eq(orders.paymentStatus, 'pending'),
          lte(orders.expiresAt, sql`clock_timestamp()`),
        ),
      )
      .returning();
    return row;
  }

  /**
   * Milliseconds the database clock still has to run before a pending order is due, rounded up.
   * Nothing when the order is not pending or is already due.
   */
  async msUntilDue(id: string): Promise<number | undefined> {
    const [row] = await this.database.db
      .select({
        ms: sql<number>`ceil(extract(epoch from (${orders.expiresAt} - clock_timestamp())) * 1000)::int`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.id, id),
          eq(orders.paymentStatus, 'pending'),
          gt(orders.expiresAt, sql`clock_timestamp()`),
        ),
      );
    return row?.ms;
  }

  /** IDs of pending orders past their deadline, oldest deadline first. */
  async findOverdueIds(limit: number): Promise<string[]> {
    const rows = await this.database.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.paymentStatus, 'pending'), lte(orders.expiresAt, sql`now()`)))
      .orderBy(asc(orders.expiresAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  /** One page of orders for the admin page. Ties break on the ID, so a page never repeats or skips a row. */
  async listForAdmin(
    query: AdminOrderListQuery,
  ): Promise<{ rows: AdminOrderRow[]; total: number }> {
    // A search is an order ID (or its first characters, such as the 8 character order number) or part of the email on the order.
    // A full ID and the 8 character order number use the primary key index (`searchMatch`).
    const search = query.search;
    const where = and(
      query.status ? eq(orders.paymentStatus, query.status) : undefined,
      query.currency ? eq(orders.currency, query.currency) : undefined,
      ...dayRange(orders.createdAt, query.from, query.to),
      search ? searchMatch(search) : undefined,
    );
    const column = {
      createdAt: orders.createdAt,
      totalMinor: orders.totalMinor,
      status: orders.paymentStatus,
      currency: orders.currency,
    }[query.sort];
    const direction = query.dir === 'asc' ? asc : desc;
    const rows = await this.database.db
      .select({
        id: orders.id,
        customerId: orders.customerId,
        customerEmail: orders.customerEmail,
        paymentStatus: orders.paymentStatus,
        currency: orders.currency,
        totalMinor: orders.totalMinor,
        itemCount: ITEM_COUNT,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
      })
      .from(orders)
      .where(where)
      .orderBy(direction(column), direction(orders.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db.select({ total: count() }).from(orders).where(where);
    return { rows, total: totals?.total ?? 0 };
  }

  /**
   * The order numbers of the dashboard. `days` is the window length (null is all time), counted back
   * from the database clock's now. Orders by status and the conversion use the creation time; the
   * refund rate and the revenue use the payment time (`paid_at`, set while an order is paid or refunded).
   */
  async dashboard(days: number | null): Promise<OrderDashboardRows> {
    const byStatusRows = await this.database.db
      .select({ status: orders.paymentStatus, n: count() })
      .from(orders)
      .where(withinLastDays(orders.createdAt, days))
      .groupBy(orders.paymentStatus);
    const byStatus: Record<OrderPaymentStatus, number> = {
      pending: 0,
      paid: 0,
      expired: 0,
      refunded: 0,
    };
    for (const row of byStatusRows) byStatus[row.status as OrderPaymentStatus] = row.n;

    const paidWhere = and(sql`${orders.paidAt} is not null`, withinLastDays(orders.paidAt, days));
    const [paid] = await this.database.db
      .select({
        paid: count(),
        refunded: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'refunded')::int`,
      })
      .from(orders)
      .where(paidWhere);
    const totals = await this.database.db
      .select({
        currency: orders.currency,
        totalMinor: sql<string>`coalesce(sum(${orders.totalMinor}), 0)::text`,
      })
      .from(orders)
      .where(paidWhere)
      .groupBy(orders.currency);
    return {
      byStatus,
      paidInWindow: { paid: paid?.paid ?? 0, refunded: paid?.refunded ?? 0 },
      paidTotals: totals.map((row) => ({
        currency: row.currency as Currency,
        totalMinor: Number(row.totalMinor),
      })),
    };
  }

  /** The IDs, among these customers, of those who have at least one pending order. */
  async customerIdsWithPending(customerIds: string[]): Promise<string[]> {
    if (customerIds.length === 0) return [];
    const rows = await this.database.db
      .selectDistinct({ customerId: orders.customerId })
      .from(orders)
      .where(and(inArray(orders.customerId, customerIds), eq(orders.paymentStatus, 'pending')));
    return rows.map((row) => row.customerId);
  }

  /** How many units of each of these products pending orders hold right now. */
  async pendingUnitsByProduct(productIds: string[]): Promise<Map<string, number>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.database.db
      .select({
        productId: orderLines.productId,
        units: sql<string>`coalesce(sum(${orderLines.quantity}), 0)::text`,
      })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(and(inArray(orderLines.productId, productIds), eq(orders.paymentStatus, 'pending')))
      .groupBy(orderLines.productId);
    return new Map(rows.map((row) => [row.productId, Number(row.units)]));
  }
}
