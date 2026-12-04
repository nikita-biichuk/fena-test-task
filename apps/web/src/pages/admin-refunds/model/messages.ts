import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What to tell an admin when an action on a refund did not go through. */
export function adminRefundErrorMessage(error: unknown): string {
  if (isApiError(error, 'REFUND_INVALID_TRANSITION')) {
    return 'This refund changed in the meantime, so the action was not applied. The list was refreshed.';
  }
  if (isApiError(error) && error.status === 404) return 'This refund no longer exists.';
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Check the reason and try again.';
  return commonApiErrorMessage(error);
}
