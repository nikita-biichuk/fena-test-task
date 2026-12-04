import type { CustomerRefundStatus, RefundStatus } from '@fena-test-task/shared';

/**
 * The refund state machine: where each status may go next. `rejected` and `refunded` are final.
 * `refund_failed` goes back to `processing` when an admin retries. Every change is a guarded
 * update that names the statuses it may come from (`allowedSources`), so a stale or repeated
 * action changes nothing.
 */
export const REFUND_TRANSITIONS: Readonly<Record<RefundStatus, readonly RefundStatus[]>> = {
  requested: ['approved', 'rejected'],
  approved: ['processing'],
  rejected: [],
  processing: ['refunded', 'refund_failed'],
  refunded: [],
  refund_failed: ['processing'],
};

/** True when a refund in `from` may move to `to`. */
export function canTransition(from: RefundStatus, to: RefundStatus): boolean {
  return REFUND_TRANSITIONS[from].includes(to);
}

/** The statuses a refund may be in to move to `to`: what the guarded update's `WHERE` lists. */
export function allowedSources(to: RefundStatus): RefundStatus[] {
  return (Object.keys(REFUND_TRANSITIONS) as RefundStatus[]).filter((from) =>
    canTransition(from, to),
  );
}

/** Statuses of a refund that still needs someone or something to act on it: the admin queue's `open` filter. */
export const OPEN_REFUND_STATUSES: readonly RefundStatus[] = [
  'requested',
  'approved',
  'processing',
  'refund_failed',
];

/**
 * A refund counts against its order unless it was rejected: an order has at most one such refund.
 * Rejected is the only status that lets the customer ask again.
 */
export function blocksNewRefund(status: RefundStatus): boolean {
  return status !== 'rejected';
}

/**
 * The status a customer is shown. A failed attempt stays internal until an admin retries it, so a
 * `refund_failed` refund reads as `processing` to the customer.
 */
export function customerStatusOf(status: RefundStatus): CustomerRefundStatus {
  return status === 'refund_failed' ? 'processing' : status;
}
