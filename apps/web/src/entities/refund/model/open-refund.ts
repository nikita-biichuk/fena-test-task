import type { CustomerRefundStatus } from './types';

/** True while a refund is still on its way (requested, approved or processing), false once it is final. */
export function isOpenRefund(status: CustomerRefundStatus): boolean {
  return status !== 'rejected' && status !== 'refunded';
}
