import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, lte, ne, sql, type SQL } from 'drizzle-orm';
import type {
  AdminRefundFilter,
  Currency,
  RefundFailureReason,
  RefundSimulatedOutcome,
  RefundStatus,
} from '@fena-test-task/shared';
import { DatabaseService } from '../database';
import { allowedSources, OPEN_REFUND_STATUSES } from './domain/refund-state';
import { refunds, type RefundRow } from './refunds.schema';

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

/** A page of refunds for the admin queue and how many match in all. */
export interface RefundPage {
  rows: RefundRow[];
  total: number;
}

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

  /** The customer's refunds, newest first. */
  listForCustomer(customerId: string, limit: number): Promise<RefundRow[]> {
    return this.database.db
      .select()
      .from(refunds)
      .where(eq(refunds.customerId, customerId))
      .orderBy(desc(refunds.createdAt), desc(refunds.id))
      .limit(limit);
  }

  /** One page of the admin queue. Open refunds come oldest first (the oldest waits longest), the rest newest first. */
  async listForAdmin(
    filter: AdminRefundFilter | undefined,
    page: number,
    pageSize: number,
  ): Promise<RefundPage> {
    const where =
      filter === undefined
        ? undefined
        : filter === 'open'
          ? inArray(refunds.status, [...OPEN_REFUND_STATUSES])
          : eq(refunds.status, filter);
    const rows = await this.database.db
      .select()
      .from(refunds)
      .where(where)
      .orderBy(
        ...(filter === 'open'
          ? [asc(refunds.createdAt), asc(refunds.id)]
          : [desc(refunds.createdAt), desc(refunds.id)]),
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [totals] = await this.database.db.select({ total: count() }).from(refunds).where(where);
    return { rows, total: totals?.total ?? 0 };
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
      .where(
        and(
          eq(refunds.status, 'refunded'),
          days === null
            ? undefined
            : sql`${refunds.completedAt} >= now() - make_interval(days => ${days})`,
        ),
      )
      .groupBy(refunds.currency);
    return rows.map((row) => ({ currency: row.currency, totalMinor: Number(row.totalMinor) }));
  }
}
