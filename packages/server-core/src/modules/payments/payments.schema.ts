import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { CURRENCIES, PAYMENT_FAILURE_REASONS, PAYMENT_OUTCOMES } from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

// Order and customer are plain IDs (other modules); a partial unique index allows
// one `succeeded` attempt per order, so even a bug cannot take money twice.
export const paymentAttempts = pgTable(
  'payment_attempts',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    orderId: uuid('order_id').notNull(),
    customerId: uuid('customer_id').notNull(),
    // The order's total and currency when the attempt was made (orders never change after placing).
    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),
    currency: text('currency').notNull(),
    outcome: text('outcome').notNull(),
    // Why a failed attempt failed: set exactly when the outcome is `failed`.
    failureReason: text('failure_reason'),
    provider: text('provider').notNull(),
    // The provider's own ID of the charge, set when it succeeded.
    providerReference: text('provider_reference'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    uniqueIndex('payment_attempts_one_success_idx')
      .on(t.orderId)
      .where(sql`${t.outcome} = 'succeeded'`),
    // One order's attempts, by time then ID: the order page and the admin transactions filter.
    index('payment_attempts_order_idx').on(t.orderId, t.createdAt, t.id),
    // My payments: one customer's attempts newest first, ID as the keyset tie break.
    index('payment_attempts_customer_idx').on(t.customerId, t.createdAt, t.id),
    // The admin transactions list: one index per sort column, each ended by the ID.
    index('payment_attempts_created_idx').on(t.createdAt, t.id),
    index('payment_attempts_amount_idx').on(t.amountMinor, t.id),
    index('payment_attempts_outcome_idx').on(t.outcome, t.id),
    check('payment_attempts_outcome_check', inList(t.outcome, PAYMENT_OUTCOMES)),
    check('payment_attempts_currency_check', inList(t.currency, CURRENCIES)),
    check(
      'payment_attempts_reason_check',
      sql`(${t.outcome} = 'failed') = (${t.failureReason} is not null) and (${t.failureReason} is null or ${inList(t.failureReason, PAYMENT_FAILURE_REASONS)})`,
    ),
    check('payment_attempts_amount_check', sql`${t.amountMinor} >= 0`),
  ],
);

export type PaymentAttemptRow = typeof paymentAttempts.$inferSelect;
