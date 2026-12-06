import { commonApiErrorMessage, isApiError, SESSION_ENDED_MESSAGE } from '@/shared/api';

/** The words for a refused account deletion. */
export function deleteAccountErrorMessage(error: unknown): string {
  if (isApiError(error, 'ACCOUNT_EMAIL_MISMATCH')) {
    return 'That is not the email of this account. Check it and try again.';
  }
  if (isApiError(error, 'CUSTOMER_HAS_PENDING_ORDER')) {
    return 'You have an order waiting for payment. Pay for it or let it expire, then delete your account.';
  }
  if (isApiError(error, 'CUSTOMER_HAS_OPEN_REFUND')) {
    return 'A refund of yours is still open. Delete your account once it is finished.';
  }
  return commonApiErrorMessage(error, {
    sessionEnded: SESSION_ENDED_MESSAGE,
    fallback: 'We could not delete your account. Try again.',
  });
}
