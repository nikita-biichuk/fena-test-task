import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { inList } from '../database';

const IDEMPOTENCY_STATUSES = ['in_progress', 'completed'] as const;

/**
 * The row is claimed before any work starts and completed in the same transaction as the work, so a
 * stored response always describes a committed change. A claim whose first request never finished
 * stops blocking once its lease ends.
 */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    endpoint: text('endpoint').notNull(),
    resourceId: text('resource_id').notNull(),
    key: text('key').notNull(),
    // Hash of the request body: the same key with another body is a client bug (422).
    requestHash: text('request_hash').notNull(),
    status: text('status').notNull().default('in_progress'),
    // Who holds the claim. Completing the row needs it, so a request whose lease was taken over
    // cannot overwrite.
    leaseToken: uuid('lease_token').notNull(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('idempotency_keys_scope_unique').on(t.endpoint, t.resourceId, t.key),
    index('idempotency_keys_expires_idx').on(t.expiresAt),
    check('idempotency_keys_status_check', inList(t.status, IDEMPOTENCY_STATUSES)),
    check(
      'idempotency_keys_completed_check',
      sql`${t.status} <> 'completed' or (${t.responseStatus} is not null and ${t.responseBody} is not null)`,
    ),
  ],
);

export type IdempotencyKeyRow = typeof idempotencyKeys.$inferSelect;
