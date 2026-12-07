import { sql } from 'drizzle-orm';
import { bigint, check, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import {
  AUDIT_ACTOR_TYPES,
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  type AuditMetadata,
} from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

/**
 * A database trigger rejects UPDATE, DELETE and TRUNCATE, with one exception: a deletion may blank the
 * personal values of a customer's rows (see `AuditService.redactPersonalData`).
 */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    category: text('category').notNull(),
    action: text('action').notNull(),
    outcome: text('outcome').notNull(),
    actorType: text('actor_type').notNull(),
    actorId: text('actor_id'),
    targetType: text('target_type'),
    targetId: text('target_id'),
    requestId: text('request_id'),
    metadata: jsonb('metadata').$type<AuditMetadata>().notNull().default({}),
    // Set once, by the redaction of a deleted customer's name, email and suspension reason.
    redactedAt: timestamp('redacted_at', { withTimezone: true }),
  },
  (t) => [
    // The admin audit list is ordered by (occurred_at, id) in either direction (keyset paging), so
    // every filter index ends with both.
    index('audit_logs_target_idx').on(t.targetType, t.targetId, t.occurredAt, t.id),
    index('audit_logs_occurred_idx').on(t.occurredAt, t.id),
    index('audit_logs_category_idx').on(t.category, t.occurredAt, t.id),
    index('audit_logs_actor_idx').on(t.actorType, t.actorId, t.occurredAt, t.id),
    check('audit_logs_category_check', inList(t.category, AUDIT_CATEGORIES)),
    check('audit_logs_outcome_check', inList(t.outcome, AUDIT_OUTCOMES)),
    check('audit_logs_actor_type_check', inList(t.actorType, AUDIT_ACTOR_TYPES)),
    check('audit_logs_target_pair_check', sql`(${t.targetType} is null) = (${t.targetId} is null)`),
  ],
);

export type AuditLogRow = typeof auditLogs.$inferSelect;
