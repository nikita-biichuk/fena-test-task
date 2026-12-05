import type { OrderPaymentStatus } from '../model/types';

export const ORDER_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  expired: 'Expired',
  refunded: 'Refunded',
};
