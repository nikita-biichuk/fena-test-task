import { commonApiErrorMessage, isApiError } from '@/shared/api';

export function customerErrorMessage(error: unknown): string {
  if (isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) {
    return 'This customer has a pending order, so the delivery country and currency cannot change yet. Wait until the order is paid or expires, or change only the name or email.';
  }
  if (isApiError(error, 'CUSTOMER_DELETED')) return 'This account was deleted and is read only.';
  if (isApiError(error, 'CUSTOMER_EMAIL_TAKEN')) return 'Another customer already has this email.';
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Check the highlighted fields and try again.';
  return commonApiErrorMessage(error, { notFound: 'This customer no longer exists.' });
}

/** The words for a refused suspension, lifting or deletion. */
export function customerActionErrorMessage(error: unknown): string {
  if (isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) {
    return 'This customer has an order waiting for payment. Wait until it is paid or expires, then try again.';
  }
  if (isApiError(error, 'CUSTOMER_HAS_OPEN_REFUND')) {
    return 'A refund for this customer is still open. Finish it or reject it, then try again.';
  }
  if (isApiError(error, 'CUSTOMER_DELETED')) return 'This account was deleted and is read only.';
  if (isApiError(error, 'CUSTOMER_ALREADY_SUSPENDED')) return 'This account is already suspended.';
  if (isApiError(error, 'CUSTOMER_NOT_SUSPENDED')) return 'This account is not suspended.';
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Enter a reason of up to 500 characters.';
  return commonApiErrorMessage(error, { notFound: 'This customer no longer exists.' });
}
