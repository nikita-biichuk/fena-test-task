import type { CustomerRefundStatus, RefundStatus } from '@fena-test-task/shared';

// `rejected` and `refunded` are final; `refund_failed`
// goes back to `processing` when an admin retries.
export const REFUND_TRANSITIONS: Readonly<Record<RefundStatus, readonly RefundStatus[]>> = {
  requested: ['approved', 'rejected'],
  approved: ['processing'],
  rejected: [],
  processing: ['refunded', 'refund_failed'],
  refunded: [],
  refund_failed: ['processing'],
};

export function canTransition(from: RefundStatus, to: RefundStatus): boolean {
  return REFUND_TRANSITIONS[from].includes(to);
}

/** What the guarded update's `WHERE` lists. */
export function allowedSources(to: RefundStatus): RefundStatus[] {
  return (Object.keys(REFUND_TRANSITIONS) as RefundStatus[]).filter((from) =>
    canTransition(from, to),
  );
}

/** The admin queue's `open` filter. */
export const OPEN_REFUND_STATUSES: readonly RefundStatus[] = [
  'requested',
  'approved',
  'processing',
  'refund_failed',
];

/** Rejected is the only status that lets the customer ask again. */
export function blocksNewRefund(status: RefundStatus): boolean {
  return status !== 'rejected';
}

/** The status the customer sees: a failed attempt stays internal, so it reads `processing`. */
export function customerStatusOf(status: RefundStatus): CustomerRefundStatus {
  return status === 'refund_failed' ? 'processing' : status;
}
