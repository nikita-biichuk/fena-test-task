import type { StatusTone } from '@/shared/ui/status-tone';
import type { OrderPaymentStatus } from '../model/types';

export const ORDER_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  pending: 'Awaiting payment',
  paid: 'Paid',
  expired: 'Expired',
  refunded: 'Refunded',
};

/** The colour of each status, the same as its badge, for a dot beside a figure. */
export const ORDER_STATUS_TONES: Record<OrderPaymentStatus, StatusTone> = {
  pending: 'warning',
  paid: 'success',
  expired: 'destructive',
  refunded: 'neutral',
};
