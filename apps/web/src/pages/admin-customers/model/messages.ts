import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What to tell an admin when a customer edit did not go through. */
export function customerErrorMessage(error: unknown): string {
  if (isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) {
    return 'This customer has a pending order, so the delivery country and currency cannot change yet. Wait until the order is paid or expires, or change only the name or email.';
  }
  if (isApiError(error, 'CUSTOMER_EMAIL_TAKEN')) return 'Another customer already has this email.';
  if (isApiError(error) && error.status === 404) return 'This customer no longer exists.';
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Check the highlighted fields and try again.';
  return commonApiErrorMessage(error);
}
