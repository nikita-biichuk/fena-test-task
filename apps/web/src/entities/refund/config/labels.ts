import type { CustomerRefundStatus, RefundStatus } from '../model/types';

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

/** What each admin queue filter is called. */
export const ADMIN_FILTER_LABELS: Record<string, string> = {
  open: 'Open',
  requested: 'Requested',
  approved: 'Approved',
  processing: 'Processing',
  refund_failed: 'Failed',
  refunded: 'Refunded',
  rejected: 'Rejected',
};
