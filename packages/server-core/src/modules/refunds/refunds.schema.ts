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

/**
 * One row per refund request. The order, the customer and the deciding admin are plain IDs: they
 * live in their own modules. The amount is the order's stored total when the refund was requested
 * (a refund is always the full total). A partial unique index lets an order have only one refund
 * that is not `rejected`, so a second open or completed refund is impossible even with a bug.
 * The outcome an admin picks is stored here, in the same guarded update that moves the refund to
 * `processing`, so the worker job and the sweeper read it from Postgres.
 */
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
    // Why an admin rejected it: set exactly when the status is `rejected`.
    rejectionReason: text('rejection_reason'),
    // The admin who approved or rejected it, and when.
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    // The outcome the admin picked for the current or last attempt: set from `processing` on.
    simulatedOutcome: text('simulated_outcome').$type<RefundSimulatedOutcome>(),
    // Why the last attempt failed: set exactly while the status is `refund_failed`.
    failureReason: text('failure_reason').$type<RefundFailureReason>(),
    // The provider's own ID of the refund, set when it succeeded.
    providerReference: text('provider_reference'),
    // How many times the refund went to `processing` (each retry adds one).
    attempts: integer('attempts').notNull().default(0),
    // When the current attempt started (database clock): the sweeper looks for stale ones.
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
    // My refunds, the whole admin queue and one status of it, newest first, ID as the keyset tie break.
    index('refunds_customer_created_idx').on(t.customerId, t.createdAt, t.id),
    index('refunds_created_idx').on(t.createdAt, t.id),
    index('refunds_status_created_idx').on(t.status, t.createdAt, t.id),
    // The `open` queue, oldest first: only the refunds that still need someone to act.
    index('refunds_open_created_idx')
      .on(t.createdAt, t.id)
      .where(sql`${t.status} in ('requested', 'approved', 'processing', 'refund_failed')`),
    // The dashboard's revenue window counts refunds by their completion time.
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

/** A stored refund row. */
export type RefundRow = typeof refunds.$inferSelect;
