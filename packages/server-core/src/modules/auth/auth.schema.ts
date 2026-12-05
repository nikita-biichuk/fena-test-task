import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { AUTH_KINDS, type AuthKind } from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

/**
 * One time login links. Only the SHA-256 hash of the token is stored, never the token. A row is
 * consumed once (`consumed_at`) and expires 15 minutes after it was made. `subject_id` is a
 * customer or an admin ID depending on `kind`; it has no foreign key because the two live in
 * other modules' tables.
 */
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
  (t) => [check('login_tokens_kind_check', inList(t.kind, AUTH_KINDS))],
);

/**
 * Server side sessions, the only source of truth for who is logged in. Only the SHA-256 hash of
 * the session ID (the cookie value) is stored. Logging out sets `revoked_at`, which ends the
 * session at once. `expires_at` slides forward on use.
 */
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
  (t) => [check('sessions_kind_check', inList(t.kind, AUTH_KINDS))],
);

/** A stored login token row. */
export type LoginTokenRow = typeof loginTokens.$inferSelect;

/** A stored session row. */
export type SessionRow = typeof sessions.$inferSelect;
