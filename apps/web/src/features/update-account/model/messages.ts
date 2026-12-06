import { commonApiErrorMessage, isApiError, SESSION_ENDED_MESSAGE } from '@/shared/api';

/** Said by Settings and by the header switch, so a refusal reads the same in both. */
export const PENDING_ORDER_MESSAGE =
  'You have an order waiting for payment, so your delivery country and currency cannot change yet. Pay for it or let it expire, then try again.';

/** The words for a failed self edit. */
export function updateAccountErrorMessage(error: unknown): string {
  if (isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) return PENDING_ORDER_MESSAGE;
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Check the highlighted fields and try again.';
  return commonApiErrorMessage(error, {
    sessionEnded: SESSION_ENDED_MESSAGE,
    fallback: 'We could not save your changes. Try again.',
  });
}
