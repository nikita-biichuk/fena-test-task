import type { AdminRefundFilter, CustomerRefundStatus, RefundStatus } from '../model/types';

/** What each refund status is called for the customer. */
export const CUSTOMER_REFUND_LABELS: Record<CustomerRefundStatus, string> = {
  requested: 'Refund requested',
  approved: 'Refund approved',
  rejected: 'Refund rejected',
  processing: 'Refund processing',
  refunded: 'Refunded',
};

/** What each refund status is called for an admin. A failed attempt is shown to admins only. */
export const ADMIN_REFUND_LABELS: Record<RefundStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  rejected: 'Rejected',
  processing: 'Processing',
  refunded: 'Refunded',
  refund_failed: 'Failed',
};

/** What each admin queue filter is called: the open queue, then each status as an admin names it. */
export const ADMIN_FILTER_LABELS = {
  open: 'Open',
  ...ADMIN_REFUND_LABELS,
} satisfies Record<AdminRefundFilter, string>;
