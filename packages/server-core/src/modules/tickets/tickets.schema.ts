import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import {
  TICKET_MESSAGE_MAX_LENGTH,
  TICKET_STATUSES,
  TICKET_SUBJECT_MAX_LENGTH,
  type TicketStatus,
} from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

// Customer and order are plain IDs (other modules), and a ticket keeps no copy of order data. The
// customer link is set only when the sender was logged in, never by matching the email.
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    status: text('status').$type<TicketStatus>().notNull().default('open'),
    // Lower case; the deleted account placeholder once anonymised.
    email: text('email').notNull(),
    customerId: uuid('customer_id'),
    orderId: uuid('order_id'),
    subject: text('subject').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    // Set exactly while the status is `closed`; the retention period counts from it.
    closedAt: timestamp('closed_at', { withTimezone: true }),
    // Set once the personal data is gone; only a closed ticket can be anonymised.
    anonymisedAt: timestamp('anonymised_at', { withTimezone: true }),
  },
  (t) => [
    // The admin list, newest first: one status, or every ticket. The ID breaks ties.
    index('support_tickets_status_created_idx').on(t.status, t.createdAt, t.id),
    index('support_tickets_created_idx').on(t.createdAt, t.id),
    // A deletion finds the tickets of one customer and the ones that carry their address.
    index('support_tickets_customer_idx').on(t.customerId),
    index('support_tickets_email_idx').on(t.email),
    // The hourly retention sweep reads only closed tickets that still hold their text.
    index('support_tickets_retention_idx')
      .on(t.closedAt)
      .where(sql`${t.status} = 'closed' and ${t.anonymisedAt} is null`),
    check('support_tickets_status_check', inList(t.status, TICKET_STATUSES)),
    check(
      'support_tickets_closed_check',
      sql`(${t.status} = 'closed') = (${t.closedAt} is not null)`,
    ),
    check(
      'support_tickets_anonymised_check',
      sql`${t.anonymisedAt} is null or ${t.status} = 'closed'`,
    ),
    check(
      'support_tickets_subject_check',
      sql`char_length(${t.subject}) between 1 and ${sql.raw(String(TICKET_SUBJECT_MAX_LENGTH))}`,
    ),
    check(
      'support_tickets_message_check',
      sql`char_length(${t.message}) between 1 and ${sql.raw(String(TICKET_MESSAGE_MAX_LENGTH))}`,
    ),
  ],
);

export type SupportTicketRow = typeof supportTickets.$inferSelect;
