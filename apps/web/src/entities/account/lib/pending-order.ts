import { isApiError } from '@/shared/api';

/** The order that blocks an account change or deletion, from the 409 problem body. */
export function pendingOrderIdOf(error: unknown): string | null {
  if (!isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) return null;
  const id = error.body['pendingOrderId'];
  return typeof id === 'string' ? id : null;
}
