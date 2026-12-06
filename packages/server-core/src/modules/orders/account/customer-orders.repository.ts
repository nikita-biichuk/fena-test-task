import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Currency } from '@fena-test-task/shared';
import { DatabaseService } from '../../../infrastructure/database';
import { orders } from '../orders.schema';

export interface PendingOrderRow {
  id: string;
  currency: Currency;
  totalMinor: number;
  expiresAt: Date;
}

export interface PaidTotals {
  count: number;
  byCurrency: { currency: Currency; totalMinor: number }[];
}

/** Queries over all the orders of one customer, for the account area and a deletion. */
@Injectable()
export class CustomerOrdersRepository {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Ascending ID order, the same order every flow that locks several orders uses. `NO KEY UPDATE`
   * is enough (the deletion changes only the email snapshot) and still waits for the `FOR UPDATE`
   * of a payment, an expiry or a refund, but it lets a payment attempt or refund row be inserted.
   */
  async lockAll(customerId: string): Promise<string[]> {
    const rows = await this.database.db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.customerId, customerId))
      .orderBy(asc(orders.id))
      .for('no key update');
    return rows.map((row) => row.id);
  }

  async findPendingId(customerId: string): Promise<string | undefined> {
    const [row] = await this.database.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.customerId, customerId), eq(orders.paymentStatus, 'pending')))
      .orderBy(asc(orders.expiresAt))
      .limit(1);
    return row?.id;
  }

  async pendingCustomerIds(customerIds: string[]): Promise<string[]> {
    if (customerIds.length === 0) return [];
    const rows = await this.database.db
      .selectDistinct({ customerId: orders.customerId })
      .from(orders)
      .where(and(inArray(orders.customerId, customerIds), eq(orders.paymentStatus, 'pending')));
    return rows.map((row) => row.customerId);
  }

  async setEmail(customerId: string, email: string): Promise<void> {
    await this.database.db
      .update(orders)
      .set({ customerEmail: email })
      .where(eq(orders.customerId, customerId));
  }

  /** Unexpired by the database clock: an overdue one is only waiting for its expiry job. */
  listPaying(customerId: string): Promise<PendingOrderRow[]> {
    return this.database.db
      .select({
        id: orders.id,
        currency: sql<Currency>`${orders.currency}`,
        totalMinor: orders.totalMinor,
        expiresAt: orders.expiresAt,
      })
      .from(orders)
      .where(
        and(
          eq(orders.customerId, customerId),
          eq(orders.paymentStatus, 'pending'),
          gt(orders.expiresAt, sql`now()`),
        ),
      )
      .orderBy(asc(orders.expiresAt), asc(orders.id));
  }

  /** Orders that were paid, a refunded one included (`paid_at` stays set on it). */
  async paidTotals(customerId: string): Promise<PaidTotals> {
    const rows = await this.database.db
      .select({
        currency: sql<Currency>`${orders.currency}`,
        count: sql<number>`count(*)::int`,
        totalMinor: sql<string>`coalesce(sum(${orders.totalMinor}), 0)::text`,
      })
      .from(orders)
      .where(and(eq(orders.customerId, customerId), isNotNull(orders.paidAt)))
      .groupBy(orders.currency);
    return {
      count: rows.reduce((sum, row) => sum + row.count, 0),
      byCurrency: rows.map((row) => ({
        currency: row.currency,
        totalMinor: Number(row.totalMinor),
      })),
    };
  }
}
