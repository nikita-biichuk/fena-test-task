import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import type { Currency, OrderPaymentStatus } from '@fena-test-task/shared';
import { DatabaseService, withinLastDays } from '../../infrastructure/database';
import { orderLines, orders, type OrderLineRow, type OrderRow } from './orders.schema';

export interface OrderWithClock {
  order: OrderRow;
  serverTime: Date;
}

export interface OrderDashboardRows {
  byStatus: Record<OrderPaymentStatus, number>;
  paidInWindow: { paid: number; refunded: number };
  paidTotals: { currency: Currency; totalMinor: number }[];
}

@Injectable()
export class OrdersRepository {
  constructor(private readonly database: DatabaseService) {}

  // `expires_at` is the database clock plus `expiryMinutes`, the same clock every expiry check and
  // countdown reads. `clock_timestamp()` and not `now()`: the transaction has already waited for the
  // product and coupon locks, and the ten minutes start when the order exists, not when it began.
  async insertOrder(
    values: Omit<typeof orders.$inferInsert, 'expiresAt'>,
    expiryMinutes: number,
  ): Promise<OrderRow> {
    const [row] = await this.database.db
      .insert(orders)
      .values({
        ...values,
        expiresAt: sql`clock_timestamp() + make_interval(mins => ${expiryMinutes})`,
      })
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

  async databaseNow(): Promise<Date> {
    const result = await this.database.db.execute<{ now: Date }>(sql`select now() as now`);
    return new Date((result.rows[0] as { now: Date }).now);
  }

  // Paying takes this lock first and keeps it through the provider call, so
  // expiry (a guarded update on this row) waits and then finds the order paid.
  async lockById(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .for('update');
    return row;
  }

  /** For a replayed placement: the first token was never stored in clear. */
  async replaceAccessTokenHash(id: string, accessTokenHash: string): Promise<void> {
    await this.database.db.update(orders).set({ accessTokenHash }).where(eq(orders.id, id));
  }

  async markPaid(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'paid', paidAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, 'pending')))
      .returning();
    return row;
  }

  async markRefunded(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'refunded', updatedAt: sql`now()` })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, 'paid')))
      .returning();
    return row;
  }

  // The deadline is judged at the update, not at transaction start, so an order that waited on a
  // lock is judged by when it got it; if a payment holds the lock, this waits and changes nothing.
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

  // An admin closes the order before its deadline: the same guarded update on `pending`, with no
  // due condition. The caller holds the row lock, so a payment cannot slip in between.
  async markExpiredNow(id: string): Promise<OrderRow | undefined> {
    const [row] = await this.database.db
      .update(orders)
      .set({ paymentStatus: 'expired', updatedAt: sql`now()` })
      .where(and(eq(orders.id, id), eq(orders.paymentStatus, 'pending')))
      .returning();
    return row;
  }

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

  async findOverdueIds(limit: number): Promise<string[]> {
    const rows = await this.database.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.paymentStatus, 'pending'), lte(orders.expiresAt, sql`now()`)))
      .orderBy(asc(orders.expiresAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  // Orders by status and conversion use the creation time; the refund rate
  // and revenue use `paid_at` (set while an order is paid or refunded).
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
