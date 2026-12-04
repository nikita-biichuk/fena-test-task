import { Injectable } from '@nestjs/common';
import { asc, desc, eq, sql } from 'drizzle-orm';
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
}
