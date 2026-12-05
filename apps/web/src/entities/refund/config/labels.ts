import type { AdminRefundFilter, CustomerRefundStatus, RefundStatus } from '../model/types';

export const CUSTOMER_REFUND_LABELS: Record<CustomerRefundStatus, string> = {
  requested: 'Refund requested',
  approved: 'Refund approved',
  rejected: 'Refund rejected',
  processing: 'Refund processing',
  refunded: 'Refunded',
};

/** A failed attempt is shown to admins only. */
export const ADMIN_REFUND_LABELS: Record<RefundStatus, string> = {
  requested: 'Requested',
  approved: 'Approved',
  rejected: 'Rejected',
  processing: 'Processing',
  refunded: 'Refunded',
  refund_failed: 'Failed',
};

export const ADMIN_FILTER_LABELS = {
  open: 'Open',
  ...ADMIN_REFUND_LABELS,
} satisfies Record<AdminRefundFilter, string>;
