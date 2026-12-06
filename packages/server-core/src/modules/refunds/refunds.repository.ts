import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  lte,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import type {
  AdminRefundListQuery,
  Currency,
  CustomerListQuery,
  ListPage,
  RefundFailureReason,
  RefundSimulatedOutcome,
  RefundStatus,
} from '@fena-test-task/shared';
import {
  DatabaseService,
  keysetPage,
  withinLastDays,
  type KeysetColumn,
} from '../../infrastructure/database';
import type { CurrencyTotal } from './domain/net-by-currency';
import { allowedSources, OPEN_REFUND_STATUSES } from './domain/refund-state';
import { refunds, type RefundRow } from './refunds.schema';

const REFUND_ID: KeysetColumn = { expression: refunds.id, type: 'uuid' };
const REFUND_CREATED: KeysetColumn = { expression: refunds.createdAt, type: 'timestamptz' };

interface NewRefund {
  orderId: string;
  customerId: string;
  amountMinor: number;
  currency: Currency;
}

type RefundPatch = {
  [K in keyof typeof refunds.$inferInsert]?: (typeof refunds.$inferInsert)[K] | SQL;
};

interface StuckRefund {
  id: string;
  attempts: number;
}

/** Every status change is a guarded update naming the statuses it may start from. */
@Injectable()
export class RefundsRepository {
  constructor(private readonly database: DatabaseService) {}

  async insert(values: NewRefund): Promise<RefundRow> {
    const [row] = await this.database.db.insert(refunds).values(values).returning();
    return row as RefundRow;
  }

  async findById(id: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db.select().from(refunds).where(eq(refunds.id, id));
    return row;
  }

  /** Take it after the order row lock. */
  async lockById(id: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(eq(refunds.id, id))
      .for('update');
    return row;
  }

  /** There is at most one. */
  async findActiveByOrder(orderId: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(and(eq(refunds.orderId, orderId), ne(refunds.status, 'rejected')));
    return row;
  }

  async findLatestByOrder(orderId: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(eq(refunds.orderId, orderId))
      .orderBy(sql`(${refunds.status} = 'rejected')`, desc(refunds.createdAt), desc(refunds.id))
      .limit(1);
    return row;
  }

  listForCustomer(customerId: string, query: CustomerListQuery): Promise<ListPage<RefundRow>> {
    return keysetPage({
      request: {
        scope: 'refunds.mine',
        sort: 'createdAt',
        dir: 'desc',
        filters: { customerId },
        cursor: query.cursor,
        limit: query.limit,
      },
      sort: REFUND_CREATED,
      id: REFUND_ID,
      fetch: ({ keys, keyset, orderBy, limit }) =>
        this.database.db
          .select({ ...getTableColumns(refunds), ...keys })
          .from(refunds)
          .where(and(eq(refunds.customerId, customerId), keyset))
          .orderBy(...orderBy)
          .limit(limit),
    });
  }

  /** Open refunds come oldest first (the oldest waits longest), the rest newest first. */
  listForAdmin(query: AdminRefundListQuery): Promise<ListPage<RefundRow>> {
    const { status: filter, customerId, orderId, cursor, limit } = query;
    const where = and(
      filter === undefined
        ? undefined
        : filter === 'open'
          ? inArray(refunds.status, [...OPEN_REFUND_STATUSES])
          : eq(refunds.status, filter),
      customerId ? eq(refunds.customerId, customerId) : undefined,
      orderId ? eq(refunds.orderId, orderId) : undefined,
    );
    return keysetPage({
      request: {
        scope: 'admin.refunds',
        sort: 'createdAt',
        dir: filter === 'open' ? 'asc' : 'desc',
        filters: { status: filter, customerId, orderId },
        cursor,
        limit,
      },
      sort: REFUND_CREATED,
      id: REFUND_ID,
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(refunds), ...keys })
          .from(refunds)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }

  approve(id: string, adminId: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'approved', { decidedBy: adminId, decidedAt: sql`now()` });
  }

  reject(id: string, adminId: string, reason: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'rejected', {
      decidedBy: adminId,
      decidedAt: sql`now()`,
      rejectionReason: reason,
    });
  }

  // Stores the outcome the admin picked in the same
  // update; the job and the sweeper read it from this row.
  startProcessing(id: string, outcome: RefundSimulatedOutcome): Promise<RefundRow | undefined> {
    return this.guarded(id, 'processing', {
      simulatedOutcome: outcome,
      attempts: sql`${refunds.attempts} + 1`,
      processingStartedAt: sql`now()`,
      failureReason: null,
    });
  }

  complete(id: string, providerReference: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'refunded', { providerReference, completedAt: sql`now()` });
  }

  fail(id: string, reason: RefundFailureReason): Promise<RefundRow | undefined> {
    return this.guarded(id, 'refund_failed', { failureReason: reason });
  }

  findStuck(olderThanSeconds: number, limit: number): Promise<StuckRefund[]> {
    return this.database.db
      .select({ id: refunds.id, attempts: refunds.attempts })
      .from(refunds)
      .where(
        and(
          eq(refunds.status, 'processing'),
          lte(refunds.processingStartedAt, sql`now() - make_interval(secs => ${olderThanSeconds})`),
        ),
      )
      .orderBy(asc(refunds.processingStartedAt))
      .limit(limit);
  }

  private async guarded(
    id: string,
    to: RefundStatus,
    set: RefundPatch,
  ): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .update(refunds)
      .set({ ...set, status: to, updatedAt: sql`now()` })
      .where(and(eq(refunds.id, id), inArray(refunds.status, allowedSources(to))))
      .returning();
    return row;
  }

  /** Counts the refund amount, which is the order's total with VAT. */
  refundedTotals(days: number | null): Promise<CurrencyTotal[]> {
    return this.sumRefundedBy(withinLastDays(refunds.completedAt, days));
  }

  /** Refunds that are not yet `refunded` or `rejected`. */
  async countOpenFor(customerId: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: count() })
      .from(refunds)
      .where(
        and(eq(refunds.customerId, customerId), inArray(refunds.status, [...OPEN_REFUND_STATUSES])),
      );
    return row?.n ?? 0;
  }

  /** Replaces the free text of the customer's rejected refunds (the column check keeps a reason on them). */
  async replaceReasonsOf(customerId: string, text: string): Promise<void> {
    await this.database.db
      .update(refunds)
      .set({ rejectionReason: text })
      .where(and(eq(refunds.customerId, customerId), eq(refunds.status, 'rejected')));
  }

  refundedTotalsFor(customerId: string): Promise<CurrencyTotal[]> {
    return this.sumRefundedBy(eq(refunds.customerId, customerId));
  }

  private async sumRefundedBy(where: SQL | undefined): Promise<CurrencyTotal[]> {
    const rows = await this.database.db
      .select({
        currency: refunds.currency,
        totalMinor: sql<string>`coalesce(sum(${refunds.amountMinor}), 0)::text`,
      })
      .from(refunds)
      .where(and(eq(refunds.status, 'refunded'), where))
      .groupBy(refunds.currency);
    return rows.map((row) => ({ currency: row.currency, totalMinor: Number(row.totalMinor) }));
  }
}
