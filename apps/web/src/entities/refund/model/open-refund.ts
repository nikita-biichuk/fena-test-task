import type { CustomerRefundStatus } from './types';

export function isOpenRefund(status: CustomerRefundStatus): boolean {
  return status !== 'rejected' && status !== 'refunded';
}
