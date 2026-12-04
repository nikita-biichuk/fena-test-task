import type { OrderPaymentStatus } from '../model/types';

/** What each payment status is called on screen. */
export const ORDER_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  expired: 'Expired',
  refunded: 'Refunded',
};
