import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../database';
import { orderLines, orders, type OrderLineRow, type OrderRow } from './orders.schema';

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

  /** The customer's newest orders first. */
  listForCustomer(customerId: string, limit: number): Promise<OrderSummaryRow[]> {
    return this.database.db
      .select({
        id: orders.id,
        paymentStatus: orders.paymentStatus,
        currency: orders.currency,
        totalMinor: orders.totalMinor,
        // Written with explicit table names: Drizzle leaves columns unqualified inside a subquery.
        itemCount: sql<number>`(select coalesce(sum(l.quantity), 0)::int from order_lines l where l.order_id = orders.id)`,
        createdAt: orders.createdAt,
        expiresAt: orders.expiresAt,
      })
      .from(orders)
      .where(eq(orders.customerId, customerId))
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(limit);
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
}
