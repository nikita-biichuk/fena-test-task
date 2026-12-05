import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, getTableColumns, sql } from 'drizzle-orm';
import type {
  AdminTransactionListQuery,
  CustomerListQuery,
  ListPage,
} from '@fena-test-task/shared';
import {
  dayRange,
  DatabaseService,
  keysetPage,
  startsWithPattern,
  type KeysetColumn,
} from '../../infrastructure/database';
import { paymentAttempts, type PaymentAttemptRow } from './payments.schema';

const ATTEMPT_ID: KeysetColumn = { expression: paymentAttempts.id, type: 'uuid' };
const ATTEMPT_CREATED: KeysetColumn = {
  expression: paymentAttempts.createdAt,
  type: 'timestamptz',
};

/** The sort columns of the transactions list. */
const TRANSACTION_SORT_COLUMNS: Record<AdminTransactionListQuery['sort'], KeysetColumn> = {
  createdAt: ATTEMPT_CREATED,
  amountMinor: { expression: paymentAttempts.amountMinor, type: 'bigint' },
  outcome: { expression: paymentAttempts.outcome, type: 'text' },
};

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

  /** One page of the customer's attempts, newest first, by keyset on (created_at, id). */
  listForCustomer(
    customerId: string,
    query: CustomerListQuery,
  ): Promise<ListPage<PaymentAttemptRow>> {
    return keysetPage({
      request: {
        scope: 'payments.mine',
        sort: 'createdAt',
        dir: 'desc',
        filters: { customerId },
        cursor: query.cursor,
        limit: query.limit,
      },
      sort: ATTEMPT_CREATED,
      id: ATTEMPT_ID,
      fetch: ({ keys, keyset, orderBy, limit }) =>
        this.database.db
          .select({ ...getTableColumns(paymentAttempts), ...keys })
          .from(paymentAttempts)
          .where(and(eq(paymentAttempts.customerId, customerId), keyset))
          .orderBy(...orderBy)
          .limit(limit),
    });
  }

  /** One page of attempts for the admin page: filters by outcome, currency, day and order, a sort. Keyset on (sort column, id). */
  listForAdmin(query: AdminTransactionListQuery): Promise<ListPage<PaymentAttemptRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const where = and(
      query.outcome ? eq(paymentAttempts.outcome, query.outcome) : undefined,
      query.currency ? eq(paymentAttempts.currency, query.currency) : undefined,
      ...dayRange(paymentAttempts.createdAt, query.from, query.to),
      query.search
        ? sql`${paymentAttempts.orderId}::text ilike ${startsWithPattern(query.search)}`
        : undefined,
    );
    return keysetPage({
      request: { scope: 'admin.transactions', sort, dir, filters, cursor, limit },
      sort: TRANSACTION_SORT_COLUMNS[sort],
      id: ATTEMPT_ID,
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(paymentAttempts), ...keys })
          .from(paymentAttempts)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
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
