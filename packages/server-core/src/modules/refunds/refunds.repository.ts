import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, getTableColumns, inArray, lte, ne, sql, type SQL } from 'drizzle-orm';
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
import { allowedSources, OPEN_REFUND_STATUSES } from './domain/refund-state';
import { refunds, type RefundRow } from './refunds.schema';

const REFUND_ID: KeysetColumn = { expression: refunds.id, type: 'uuid' };
const REFUND_CREATED: KeysetColumn = { expression: refunds.createdAt, type: 'timestamptz' };

/** What a new refund is created with. The rest has defaults. */
export interface NewRefund {
  orderId: string;
  customerId: string;
  amountMinor: number;
  currency: Currency;
}

/** Columns a guarded update may set, each a value or an SQL expression such as `now()`. */
type RefundPatch = {
  [K in keyof typeof refunds.$inferInsert]?: (typeof refunds.$inferInsert)[K] | SQL;
};

/** A refund that has been processing for too long, and the attempt that was lost. */
export interface StuckRefund {
  id: string;
  attempts: number;
}

/**
 * Refund queries. Uses the current transaction when there is one. Every status change is a
 * guarded update that names the statuses it may start from (`allowedSources`), so a repeated or
 * stale action changes nothing and returns `undefined`.
 */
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

  /** Locks the refund row until the transaction ends. Take it after the order row lock. */
  async lockById(id: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(eq(refunds.id, id))
      .for('update');
    return row;
  }

  /** The order's refund that is not rejected (open or completed). There is at most one. */
  async findActiveByOrder(orderId: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(and(eq(refunds.orderId, orderId), ne(refunds.status, 'rejected')));
    return row;
  }

  /** The refund to show for an order: its open or completed one, else the latest rejected one. */
  async findLatestByOrder(orderId: string): Promise<RefundRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(refunds)
      .where(eq(refunds.orderId, orderId))
      .orderBy(sql`(${refunds.status} = 'rejected')`, desc(refunds.createdAt), desc(refunds.id))
      .limit(1);
    return row;
  }

  /** One page of the customer's refunds, newest first, by keyset on (created_at, id). */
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

  /** One page of the admin queue. Open refunds come oldest first (the oldest waits longest), the rest newest first. Keyset on (created_at, id). */
  listForAdmin(query: AdminRefundListQuery): Promise<ListPage<RefundRow>> {
    const { status: filter, cursor, limit } = query;
    const where =
      filter === undefined
        ? undefined
        : filter === 'open'
          ? inArray(refunds.status, [...OPEN_REFUND_STATUSES])
          : eq(refunds.status, filter);
    return keysetPage({
      request: {
        scope: 'admin.refunds',
        sort: 'createdAt',
        dir: filter === 'open' ? 'asc' : 'desc',
        filters: { status: filter },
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

  /** `requested` to `approved`. */
  approve(id: string, adminId: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'approved', { decidedBy: adminId, decidedAt: sql`now()` });
  }

  /** `requested` to `rejected`, with the reason the customer is told. */
  reject(id: string, adminId: string, reason: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'rejected', {
      decidedBy: adminId,
      decidedAt: sql`now()`,
      rejectionReason: reason,
    });
  }

  /**
   * `approved` or `refund_failed` to `processing`, storing the outcome the admin picked in the
   * same update, starting a new attempt and clearing the last failure. The job and the sweeper
   * read the outcome from this row.
   */
  startProcessing(id: string, outcome: RefundSimulatedOutcome): Promise<RefundRow | undefined> {
    return this.guarded(id, 'processing', {
      simulatedOutcome: outcome,
      attempts: sql`${refunds.attempts} + 1`,
      processingStartedAt: sql`now()`,
      failureReason: null,
    });
  }

  /** `processing` to `refunded`. */
  complete(id: string, providerReference: string): Promise<RefundRow | undefined> {
    return this.guarded(id, 'refunded', { providerReference, completedAt: sql`now()` });
  }

  /** `processing` to `refund_failed`, with why. An admin may retry from here. */
  fail(id: string, reason: RefundFailureReason): Promise<RefundRow | undefined> {
    return this.guarded(id, 'refund_failed', { failureReason: reason });
  }

  /** Refunds that have been `processing` for more than `olderThanSeconds` by the database clock, oldest first. */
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

  /**
   * The total refunded per currency: refunds completed within the last `days` days of the database
   * clock (null is all time). Counts the refund amount, which is the order's total with VAT.
   */
  async refundedTotals(days: number | null): Promise<{ currency: Currency; totalMinor: number }[]> {
    const rows = await this.database.db
      .select({
        currency: refunds.currency,
        totalMinor: sql<string>`coalesce(sum(${refunds.amountMinor}), 0)::text`,
      })
      .from(refunds)
      .where(and(eq(refunds.status, 'refunded'), withinLastDays(refunds.completedAt, days)))
      .groupBy(refunds.currency);
    return rows.map((row) => ({ currency: row.currency, totalMinor: Number(row.totalMinor) }));
  }
}
