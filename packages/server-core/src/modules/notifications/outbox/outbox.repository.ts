import { Injectable } from '@nestjs/common';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { and, asc, count, eq, getTableColumns, inArray, lt, or, sql } from 'drizzle-orm';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  type AdminEmailListQuery,
  type ListPage,
} from '@fena-test-task/shared';
import { DatabaseService, keysetPage, type KeysetColumn } from '../../../infrastructure/database';
import { emailOutbox, type OutboxRow } from '../notifications.schema';

// A failed row always has `failed_at`, but the column
// is nullable, so a NULL sorts as the largest value.
const FAILED_EMAIL_SORT_COLUMNS: Record<AdminEmailListQuery['sort'], KeysetColumn> = {
  failedAt: { expression: emailOutbox.failedAt, type: 'timestamptz', nullable: true },
  createdAt: { expression: emailOutbox.createdAt, type: 'timestamptz' },
  attempts: { expression: emailOutbox.attempts, type: 'integer' },
};

const SECRET_REMOVED = '[removed after sending]';

const ANONYMISED_CONTENT = '[removed after the account was deleted]';

const RECIPIENT_DELETED = 'The recipient deleted their account, nothing was sent.';

// Free text an admin typed that may name the person (the reason of a rejected refund).
const FREE_TEXT_VARIABLES = ['reason'];

const SECRET_VARIABLES = [
  ...new Set(
    EMAIL_TYPES.flatMap((type) =>
      EMAIL_TEMPLATE_DEFINITIONS[type].variables
        .filter((variable) => variable.secret === true)
        .map((variable) => variable.name),
    ),
  ),
];

/** The rows of one person: by who the email is about, which orders it is about and where it went. */
export interface OutboxOwner {
  customerId: string;
  orderIds: readonly string[];
  emails: readonly string[];
}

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

  async recordError(id: string, error: string): Promise<void> {
    await this.database.db
      .update(emailOutbox)
      .set({ lastError: error, updatedAt: sql`now()` })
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

  // A row already rendered keeps its stored bodies, which name the customer: they are replaced. An
  // unrendered one renders later from the anonymised variables. A row not yet sent can no longer
  // reach anyone (the placeholder cannot receive mail), so it ends as failed with the reason
  // instead of retrying into the dead letter queue.
  async anonymise(owner: OutboxOwner, anonymous: { email: string; name: string }): Promise<number> {
    const rendered = sql`${emailOutbox.renderedAt} is not null`;
    const unsent = sql`${emailOutbox.status} in ('pending', 'queued')`;
    const hidden = (column: AnyPgColumn) =>
      sql`case when ${rendered} then ${ANONYMISED_CONTENT} else ${column} end`;
    const ifUnsent = (column: AnyPgColumn, value: ReturnType<typeof sql>) =>
      sql`case when ${unsent} then ${value} else ${column} end`;
    const rows = await this.database.db
      .update(emailOutbox)
      .set({
        toEmail: anonymous.email,
        variables: this.anonymousVariables(anonymous.name),
        subject: hidden(emailOutbox.subject),
        bodyHtml: hidden(emailOutbox.bodyHtml),
        bodyText: hidden(emailOutbox.bodyText),
        status: ifUnsent(emailOutbox.status, sql`'failed'`),
        failedAt: ifUnsent(emailOutbox.failedAt, sql`now()`),
        lastError: ifUnsent(emailOutbox.lastError, sql`${RECIPIENT_DELETED}::text`),
        updatedAt: sql`now()`,
      })
      .where(
        or(
          and(eq(emailOutbox.targetType, 'customer'), eq(emailOutbox.targetId, owner.customerId)),
          owner.orderIds.length > 0
            ? and(
                eq(emailOutbox.targetType, 'order'),
                inArray(emailOutbox.targetId, [...owner.orderIds]),
              )
            : undefined,
          owner.emails.length > 0 ? inArray(emailOutbox.toEmail, [...owner.emails]) : undefined,
        ),
      )
      .returning({ id: emailOutbox.id });
    return rows.length;
  }

  private anonymousVariables(name: string) {
    const replace = (variable: string, value: string) =>
      sql`case when jsonb_exists(${emailOutbox.variables}, ${variable}) then jsonb_build_object(${variable}::text, ${value}::text) else '{}'::jsonb end`;
    return [
      ['name', name],
      ...FREE_TEXT_VARIABLES.map((variable) => [variable, ANONYMISED_CONTENT]),
      ...SECRET_VARIABLES.map((variable) => [variable, SECRET_REMOVED]),
    ].reduce(
      (variables, [variable, value]) =>
        sql`(${variables} || ${replace(variable as string, value as string)})`,
      sql`${emailOutbox.variables}`,
    );
  }
}
