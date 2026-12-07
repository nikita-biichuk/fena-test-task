import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, getTableColumns, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  DELETED_EMAIL_DOMAIN,
  type AdminEmailListQuery,
  type ListPage,
} from '@fena-test-task/shared';
import {
  DatabaseService,
  deleteBatchWhere,
  keysetPage,
  olderThanDays,
  type KeysetColumn,
} from '../../../infrastructure/database';
import { emailOutbox, type OutboxRow } from '../notifications.schema';

// A failed row always has `failed_at`, but the column
// is nullable, so a NULL sorts as the largest value.
const FAILED_EMAIL_SORT_COLUMNS: Record<AdminEmailListQuery['sort'], KeysetColumn> = {
  failedAt: { expression: emailOutbox.failedAt, type: 'timestamptz', nullable: true },
  createdAt: { expression: emailOutbox.createdAt, type: 'timestamptz' },
  attempts: { expression: emailOutbox.attempts, type: 'integer' },
};

const SECRET_REMOVED = '[removed after sending]';

/** Outbox queries; every status change is a guarded UPDATE, so racing workers cannot both win. */
@Injectable()
export class OutboxRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db.select().from(emailOutbox).where(eq(emailOutbox.id, id));
    return row;
  }

  async lockById(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(emailOutbox)
      .where(eq(emailOutbox.id, id))
      .for('update');
    return row;
  }

  /** Rows of one type queued to one address in the last `minutes`, on the database clock. */
  async countQueuedTo(type: string, toEmail: string, minutes: number): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.type, type),
          eq(emailOutbox.toEmail, toEmail),
          sql`${emailOutbox.createdAt} >= now() - make_interval(mins => ${minutes})`,
        ),
      );
    return row?.total ?? 0;
  }

  async existsSince(type: string, target: { type: string; id: string }, since: Date) {
    const [row] = await this.database.db
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(
        and(
          eq(emailOutbox.type, type),
          eq(emailOutbox.targetType, target.type),
          eq(emailOutbox.targetId, target.id),
          gte(emailOutbox.createdAt, since),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async countByStatus(status: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: count() })
      .from(emailOutbox)
      .where(eq(emailOutbox.status, status));
    return row?.n ?? 0;
  }

  pageFailed(query: AdminEmailListQuery): Promise<ListPage<OutboxRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const where = and(
      eq(emailOutbox.status, 'failed'),
      query.type ? eq(emailOutbox.type, query.type) : undefined,
    );
    return keysetPage({
      request: { scope: 'admin.emails', sort, dir, filters, cursor, limit },
      sort: FAILED_EMAIL_SORT_COLUMNS[sort],
      id: { expression: emailOutbox.id, type: 'uuid' },
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(emailOutbox), ...keys })
          .from(emailOutbox)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }

  /** Concurrent relays skip locked rows. */
  async claimPending(
    limit: number,
  ): Promise<{ id: string; type: string; requestId: string | null }[]> {
    const claimed = this.database.db
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(eq(emailOutbox.status, 'pending'))
      .orderBy(asc(emailOutbox.createdAt))
      .limit(limit)
      .for('update', { skipLocked: true });
    return this.database.db
      .update(emailOutbox)
      .set({ status: 'queued', queuedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.status, 'pending'), inArray(emailOutbox.id, claimed)))
      .returning({ id: emailOutbox.id, type: emailOutbox.type, requestId: emailOutbox.requestId });
  }

  async revertToPending(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.database.db
      .update(emailOutbox)
      .set({ status: 'pending', queuedAt: null, updatedAt: sql`now()` })
      .where(and(inArray(emailOutbox.id, ids), eq(emailOutbox.status, 'queued')));
  }

  async requeueStuck(olderThanMs: number): Promise<number> {
    // The cutoff is the database clock, the one `queued_at` was written with.
    const rows = await this.database.db
      .update(emailOutbox)
      .set({ status: 'pending', queuedAt: null, updatedAt: sql`now()` })
      .where(
        and(
          eq(emailOutbox.status, 'queued'),
          lt(emailOutbox.queuedAt, sql`now() - make_interval(secs => ${olderThanMs / 1000})`),
        ),
      )
      .returning({ id: emailOutbox.id });
    return rows.length;
  }

  // Returns the row only while it is still `queued`; refreshes
  // `queued_at` so the stuck timeout measures inactivity, not row age.
  async startAttempt(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({
        attempts: sql`${emailOutbox.attempts} + 1`,
        queuedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'queued')))
      .returning();
    return row;
  }

  // Guarded on the recipient it was rendered for: a deletion that committed meanwhile changed the
  // recipient and the variables, so this stale text must not be stored.
  async storeRendering(
    id: string,
    renderedFor: string,
    rendered: { subject: string; bodyHtml: string; bodyText: string },
  ): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({ ...rendered, renderedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(emailOutbox.id, id),
          eq(emailOutbox.toEmail, renderedFor),
          sql`${emailOutbox.renderedAt} is null`,
        ),
      )
      .returning();
    return row;
  }

  // `sent` is final, so only `failed` blocks it; a `pending`
  // row is accepted as the relay may have requeued it mid send.
  async markSent(id: string, secretVariables: readonly string[] = []): Promise<boolean> {
    const rows = await this.database.db
      .update(emailOutbox)
      .set({
        status: 'sent',
        sentAt: sql`now()`,
        lastError: null,
        updatedAt: sql`now()`,
        // A sent email is never resent, so a secret it held (a login link) is removed from the row.
        ...(secretVariables.length > 0 ? this.withoutSecrets(secretVariables) : {}),
      })
      .where(and(eq(emailOutbox.id, id), inArray(emailOutbox.status, ['queued', 'pending'])))
      .returning({ id: emailOutbox.id });
    return rows.length > 0;
  }

  private withoutSecrets(names: readonly string[]) {
    const removed = Object.fromEntries(names.map((name) => [name, SECRET_REMOVED]));
    return {
      variables: sql`${emailOutbox.variables} || ${JSON.stringify(removed)}::jsonb`,
      bodyHtml: SECRET_REMOVED,
      bodyText: SECRET_REMOVED,
    };
  }

  // `queued_at` moves to the end of the wait before the next attempt, so a row that is only waiting
  // for its delayed job is not taken for a lost one by the relay.
  async recordError(id: string, error: string, retryInMs = 0): Promise<void> {
    await this.database.db
      .update(emailOutbox)
      .set({
        lastError: error,
        queuedAt: sql`now() + make_interval(secs => ${retryInMs / 1000})`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'queued')));
  }

  async markFailed(id: string, error: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({ status: 'failed', failedAt: sql`now()`, lastError: error, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'queued')))
      .returning();
    return row;
  }

  /** Locks the oldest failed rows an admin may retry (never the placeholder address of a deleted account). */
  async lockFailedForRetry(type: string | undefined, limit: number): Promise<OutboxRow[]> {
    return this.database.db
      .select()
      .from(emailOutbox)
      .where(this.retryableFailed(type))
      .orderBy(asc(emailOutbox.failedAt), asc(emailOutbox.id))
      .limit(limit)
      .for('update', { skipLocked: true });
  }

  countRetryableFailed(type: string | undefined): Promise<number> {
    return this.database.db
      .select({ n: count() })
      .from(emailOutbox)
      .where(this.retryableFailed(type))
      .then(([row]) => row?.n ?? 0);
  }

  private retryableFailed(type: string | undefined) {
    return and(
      eq(emailOutbox.status, 'failed'),
      sql`${emailOutbox.toEmail} not like ${`%@${DELETED_EMAIL_DOMAIN}`}`,
      type ? eq(emailOutbox.type, type) : undefined,
    );
  }

  /** The attempt counter is reset. */
  async resetFailed(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({
        status: 'pending',
        attempts: 0,
        failedAt: null,
        queuedAt: null,
        updatedAt: sql`now()`,
      })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'failed')))
      .returning();
    return row;
  }

  /** Only `sent` rows: a `failed` one may still be retried by the admin, an unsent one is still to do. */
  purgeSentBatch(days: number, limit: number): Promise<number> {
    return deleteBatchWhere(
      this.database.db,
      emailOutbox,
      sql`${eq(emailOutbox.status, 'sent')} and ${olderThanDays(emailOutbox.sentAt, days)}`,
      limit,
    );
  }
}
