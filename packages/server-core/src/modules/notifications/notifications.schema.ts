import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { inList } from '../../infrastructure/database';
import { OUTBOX_STATUSES } from './domain/outbox-status';

/** Admin editable template of each email type: subject plus Markdown body. */
export const emailTemplates = pgTable('email_templates', {
  type: text('type').primaryKey(),
  subject: text('subject').notNull(),
  bodyMarkdown: text('body_markdown').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .default(sql`now()`),
  updatedBy: text('updated_by'),
});

/**
 * The record of every email. Written in the same transaction as the change that caused it,
 * so an email exists only if that change committed. Redis only holds a to do list built from it.
 */
export const emailOutbox = pgTable(
  'email_outbox',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    type: text('type').notNull(),
    toEmail: text('to_email').notNull(),
    variables: jsonb('variables').$type<Record<string, string>>().notNull().default({}),
    status: text('status').notNull().default('pending'),
    // Rendered once, on the first send attempt. A retry resends exactly this content.
    subject: text('subject'),
    bodyHtml: text('body_html'),
    bodyText: text('body_text'),
    renderedAt: timestamp('rendered_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    // Optional link to what the email is about, e.g. the order. Same convention as audit rows.
    targetType: text('target_type'),
    targetId: text('target_id'),
    requestId: text('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    queuedAt: timestamp('queued_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('email_outbox_status_idx').on(t.status, t.createdAt),
    index('email_outbox_target_idx').on(t.targetType, t.targetId),
    // The admin failed emails list: only failed rows, one index per sort column, each ended by the ID.
    index('email_outbox_failed_failed_at_idx')
      .on(t.failedAt, t.id)
      .where(sql`${t.status} = 'failed'`),
    index('email_outbox_failed_created_idx')
      .on(t.createdAt, t.id)
      .where(sql`${t.status} = 'failed'`),
    index('email_outbox_failed_attempts_idx')
      .on(t.attempts, t.id)
      .where(sql`${t.status} = 'failed'`),
    check('email_outbox_status_check', inList(t.status, OUTBOX_STATUSES)),
    check(
      'email_outbox_target_pair_check',
      sql`(${t.targetType} is null) = (${t.targetId} is null)`,
    ),
  ],
);

/** A stored template row. */
export type EmailTemplateRow = typeof emailTemplates.$inferSelect;

/** A stored outbox row. */
export type OutboxRow = typeof emailOutbox.$inferSelect;
