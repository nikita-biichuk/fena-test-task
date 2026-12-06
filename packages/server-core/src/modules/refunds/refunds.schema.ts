import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  CURRENCIES,
  REFUND_FAILURE_REASONS,
  REFUND_SIMULATED_OUTCOMES,
  REFUND_STATUSES,
  type Currency,
  type RefundFailureReason,
  type RefundSimulatedOutcome,
  type RefundStatus,
} from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

// Order, customer and admin are plain IDs (other modules). A partial unique
// index allows one refund per order that is not `rejected`, even with a bug.
// The picked outcome is stored in the update that moves it to `processing`.
export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    orderId: uuid('order_id').notNull(),
    customerId: uuid('customer_id').notNull(),
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').$type<Currency>().notNull(),
    status: text('status').$type<RefundStatus>().notNull().default('requested'),
    // Set exactly when the status is `rejected`.
    rejectionReason: text('rejection_reason'),
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    // Set from `processing` on.
    simulatedOutcome: text('simulated_outcome').$type<RefundSimulatedOutcome>(),
    // Set exactly while the status is `refund_failed`.
    failureReason: text('failure_reason').$type<RefundFailureReason>(),
    providerReference: text('provider_reference'),
    // Counts each move to `processing`.
    attempts: integer('attempts').notNull().default(0),
    /** The sweeper looks for stale ones. */
    processingStartedAt: timestamp('processing_started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    uniqueIndex('refunds_one_open_per_order_idx')
      .on(t.orderId)
      .where(sql`${t.status} <> 'rejected'`),
    // My refunds, the admin queue and one status of it: newest first, ID breaks ties.
    index('refunds_customer_created_idx').on(t.customerId, t.createdAt, t.id),
    // The admin queue of one order: includes its rejected refunds, which the unique index skips.
    index('refunds_order_created_idx').on(t.orderId, t.createdAt, t.id),
    index('refunds_created_idx').on(t.createdAt, t.id),
    index('refunds_status_created_idx').on(t.status, t.createdAt, t.id),
    index('refunds_open_created_idx')
      .on(t.createdAt, t.id)
      .where(sql`${t.status} in ('requested', 'approved', 'processing', 'refund_failed')`),
    /** The dashboard's revenue window counts refunds by their completion time. */
    index('refunds_completed_idx')
      .on(t.completedAt)
      .where(sql`${t.status} = 'refunded'`),
    index('refunds_processing_idx')
      .on(t.processingStartedAt)
      .where(sql`${t.status} = 'processing'`),
    check('refunds_status_check', inList(t.status, REFUND_STATUSES)),
    check('refunds_currency_check', inList(t.currency, CURRENCIES)),
    check('refunds_amount_check', sql`${t.amountMinor} >= 0`),
    check('refunds_attempts_check', sql`${t.attempts} >= 0`),
    check(
      'refunds_rejection_check',
      sql`(${t.status} = 'rejected') = (${t.rejectionReason} is not null)`,
    ),
    check(
      'refunds_outcome_check',
      sql`(${t.status} in ('processing', 'refunded', 'refund_failed')) = (${t.simulatedOutcome} is not null) and (${t.simulatedOutcome} is null or ${inList(t.simulatedOutcome, REFUND_SIMULATED_OUTCOMES)})`,
    ),
    check(
      'refunds_failure_check',
      sql`(${t.status} = 'refund_failed') = (${t.failureReason} is not null) and (${t.failureReason} is null or ${inList(t.failureReason, REFUND_FAILURE_REASONS)})`,
    ),
    check(
      'refunds_completed_check',
      sql`(${t.status} = 'refunded') = (${t.completedAt} is not null) and (${t.status} = 'refunded') = (${t.providerReference} is not null)`,
    ),
    check('refunds_decided_check', sql`(${t.status} = 'requested') = (${t.decidedAt} is null)`),
  ],
);

export type RefundRow = typeof refunds.$inferSelect;
