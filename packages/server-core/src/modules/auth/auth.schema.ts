import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { AUTH_KINDS, type AuthKind } from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

// Only the SHA-256 hash of the token is stored. `subject_id` is a customer
// or admin ID by `kind`, with no foreign key (other modules' tables).
export const loginTokens = pgTable(
  'login_tokens',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    tokenHash: text('token_hash').notNull().unique(),
    kind: text('kind').$type<AuthKind>().notNull(),
    subjectId: uuid('subject_id').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    check('login_tokens_kind_check', inList(t.kind, AUTH_KINDS)),
    // The purge of old tokens reads an index for each of its two conditions.
    index('login_tokens_expires_idx').on(t.expiresAt),
    index('login_tokens_consumed_idx')
      .on(t.consumedAt)
      .where(sql`${t.consumedAt} is not null`),
  ],
);

// Only the SHA-256 hash of the session ID (the cookie value) is stored;
// logging out sets `revoked_at`, which ends the session at once.
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    sessionHash: text('session_hash').notNull().unique(),
    kind: text('kind').$type<AuthKind>().notNull(),
    subjectId: uuid('subject_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    check('sessions_kind_check', inList(t.kind, AUTH_KINDS)),
    // Ending every live session of one person (a suspension, a deletion) reads only these rows.
    index('sessions_subject_live_idx')
      .on(t.subjectId, t.kind)
      .where(sql`${t.revokedAt} is null`),
    // No index on expires_at: touchSession rewrites it on a live session once its last use is over
    // a minute old (so, on every active session), and an index would make each of those updates
    // non-HOT. The hourly purge reads the table instead.
    index('sessions_revoked_idx')
      .on(t.revokedAt)
      .where(sql`${t.revokedAt} is not null`),
  ],
);

export type LoginTokenRow = typeof loginTokens.$inferSelect;

export type SessionRow = typeof sessions.$inferSelect;
