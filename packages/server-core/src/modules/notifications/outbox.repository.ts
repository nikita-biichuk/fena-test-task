import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { AdminEmailListQuery } from '@fena-test-task/shared';
import { DatabaseService } from '../database';
import { emailOutbox, type OutboxRow } from './notifications.schema';

const SECRET_REMOVED = '[removed after sending]';

/**
 * Outbox queries. Every status change is a guarded UPDATE (`WHERE status = ...`), so two
 * workers racing on one row can never both win, and a `sent` row is never changed again.
 */
@Injectable()
export class OutboxRepository {
  constructor(private readonly database: DatabaseService) {}

  async findById(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db.select().from(emailOutbox).where(eq(emailOutbox.id, id));
    return row;
  }

  /** Reads a row and locks it until the transaction ends. */
  async lockById(id: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(emailOutbox)
      .where(eq(emailOutbox.id, id))
      .for('update');
    return row;
  }

  listByStatus(status: string, limit: number, offset: number): Promise<OutboxRow[]> {
    return this.database.db
      .select()
      .from(emailOutbox)
      .where(eq(emailOutbox.status, status))
      .orderBy(desc(emailOutbox.createdAt))
      .limit(limit)
      .offset(offset);
  }

  /** How many rows have this status right now. */
  async countByStatus(status: string): Promise<number> {
    const [row] = await this.database.db
      .select({ n: count() })
      .from(emailOutbox)
      .where(eq(emailOutbox.status, status));
    return row?.n ?? 0;
  }

  /** One page of failed rows for the admin page: an optional type filter and a sort. Ties break on the ID. */
  async pageFailed(query: AdminEmailListQuery): Promise<{ rows: OutboxRow[]; total: number }> {
    const where = and(
      eq(emailOutbox.status, 'failed'),
      query.type ? eq(emailOutbox.type, query.type) : undefined,
    );
    const column = {
      failedAt: emailOutbox.failedAt,
      createdAt: emailOutbox.createdAt,
      attempts: emailOutbox.attempts,
    }[query.sort];
    const direction = query.dir === 'asc' ? asc : desc;
    const rows = await this.database.db
      .select()
      .from(emailOutbox)
      .where(where)
      .orderBy(direction(column), direction(emailOutbox.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db.select({ n: count() }).from(emailOutbox).where(where);
    return { rows, total: totals?.n ?? 0 };
  }

  /** Moves up to `limit` pending rows to `queued` and returns them. Concurrent relays skip locked rows. */
  async claimPending(limit: number): Promise<{ id: string; requestId: string | null }[]> {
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
      .returning({ id: emailOutbox.id, requestId: emailOutbox.requestId });
  }

  /** Puts rows back to `pending`, e.g. when adding their jobs to Redis failed. */
  async revertToPending(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.database.db
      .update(emailOutbox)
      .set({ status: 'pending', queuedAt: null, updatedAt: sql`now()` })
      .where(and(inArray(emailOutbox.id, ids), eq(emailOutbox.status, 'queued')));
  }

  /** Puts rows stuck in `queued` for longer than `olderThanMs` back to `pending`. Returns how many. */
  async requeueStuck(olderThanMs: number): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMs);
    const rows = await this.database.db
      .update(emailOutbox)
      .set({ status: 'pending', queuedAt: null, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.status, 'queued'), lt(emailOutbox.queuedAt, cutoff)))
      .returning({ id: emailOutbox.id });
    return rows.length;
  }

  /**
   * Counts a send attempt. Returns the row only if it is still `queued`, otherwise nothing is sent.
   * Refreshes `queued_at`, so the stuck timeout measures inactivity, not the age of the row.
   */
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

  /** Stores the rendered email once. Returns nothing if another attempt already rendered it. */
  async storeRendering(
    id: string,
    rendered: { subject: string; bodyHtml: string; bodyText: string },
  ): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({ ...rendered, renderedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.id, id), sql`${emailOutbox.renderedAt} is null`))
      .returning();
    return row;
  }

  /**
   * `queued` (or `pending`, if the relay requeued the row mid send) to `sent`. `sent` is final,
   * so only `failed` blocks it. Returns false if the row was not in one of those states. The
   * values of `secretVariables` and the rendered body are removed from the row.
   */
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

  async recordError(id: string, error: string): Promise<void> {
    await this.database.db
      .update(emailOutbox)
      .set({ lastError: error, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'queued')));
  }

  /** `queued` to `failed` after the last attempt. Returns the row, or nothing if it was not `queued`. */
  async markFailed(id: string, error: string): Promise<OutboxRow | undefined> {
    const [row] = await this.database.db
      .update(emailOutbox)
      .set({ status: 'failed', failedAt: sql`now()`, lastError: error, updatedAt: sql`now()` })
      .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'queued')))
      .returning();
    return row;
  }

  /** `failed` to `pending`, with the attempt counter reset. Returns nothing if the row was not `failed`. */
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
}
