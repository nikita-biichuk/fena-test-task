import { commonApiErrorMessage, isApiError } from '@/shared/api';

export function adminRefundErrorMessage(error: unknown): string {
  if (isApiError(error, 'REFUND_INVALID_TRANSITION')) {
    return 'This refund changed in the meantime, so the action was not applied. The list was refreshed.';
  }
  if (isApiError(error, 'VALIDATION_FAILED')) return 'Check the reason and try again.';
  return commonApiErrorMessage(error, { notFound: 'This refund no longer exists.' });
}
