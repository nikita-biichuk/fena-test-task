import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { AdminTransactionListQuery } from '@fena-test-task/shared';
import { dayRange, DatabaseService, startsWithPattern } from '../../infrastructure/database';
import { paymentAttempts, type PaymentAttemptRow } from './payments.schema';

/** Payment attempt queries. Uses the current transaction when there is one. */
@Injectable()
export class PaymentsRepository {
  constructor(private readonly database: DatabaseService) {}

  async insertAttempt(values: typeof paymentAttempts.$inferInsert): Promise<PaymentAttemptRow> {
    const [row] = await this.database.db.insert(paymentAttempts).values(values).returning();
    return row as PaymentAttemptRow;
  }

  /** How many attempts the order has had so far, for numbering the next one. */
  async countForOrder(orderId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: count() })
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, orderId));
    return row?.n ?? 0;
  }

  /** The customer's attempts, newest first. */
  listForCustomer(customerId: string, limit: number, offset: number): Promise<PaymentAttemptRow[]> {
    return this.database.db
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.customerId, customerId))
      .orderBy(desc(paymentAttempts.createdAt), desc(paymentAttempts.id))
      .limit(limit)
      .offset(offset);
  }

  /** One page of attempts for the admin page: filters by outcome, currency, day and order, a sort. Ties break on the ID. */
  async listForAdmin(
    query: AdminTransactionListQuery,
  ): Promise<{ rows: PaymentAttemptRow[]; total: number }> {
    const where = and(
      query.outcome ? eq(paymentAttempts.outcome, query.outcome) : undefined,
      query.currency ? eq(paymentAttempts.currency, query.currency) : undefined,
      ...dayRange(paymentAttempts.createdAt, query.from, query.to),
      query.search
        ? sql`${paymentAttempts.orderId}::text ilike ${startsWithPattern(query.search)}`
        : undefined,
    );
    const column = {
      createdAt: paymentAttempts.createdAt,
      amountMinor: paymentAttempts.amountMinor,
      outcome: paymentAttempts.outcome,
    }[query.sort];
    const direction = query.dir === 'asc' ? asc : desc;
    const rows = await this.database.db
      .select()
      .from(paymentAttempts)
      .where(where)
      .orderBy(direction(column), direction(paymentAttempts.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db
      .select({ total: count() })
      .from(paymentAttempts)
      .where(where);
    return { rows, total: totals?.total ?? 0 };
  }

  /** Every attempt of one order, oldest first. */
  listForOrder(orderId: string): Promise<PaymentAttemptRow[]> {
    return this.database.db
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, orderId))
      .orderBy(asc(paymentAttempts.createdAt), asc(paymentAttempts.id));
  }
}
