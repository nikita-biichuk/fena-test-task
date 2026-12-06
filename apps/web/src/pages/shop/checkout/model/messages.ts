import { ACCOUNT_SUSPENDED_MESSAGE } from '@fena-test-task/shared';
import {
  NETWORK_ERROR_MESSAGE,
  SERVER_ERROR_MESSAGE,
  isApiError,
  isRateLimited,
  rateLimitedMessage,
} from '@/shared/api';

/** Server messages that name a product are kept. */
export function checkoutErrorMessage(error: unknown): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  if (isApiError(error, 'ACCOUNT_SUSPENDED')) return ACCOUNT_SUSPENDED_MESSAGE;
  if (isApiError(error, 'REQUEST_IN_PROGRESS')) {
    return 'Your order is still being placed. Try again in a moment.';
  }
  if (isApiError(error) && error.status < 500) return error.message;
  return SERVER_ERROR_MESSAGE;
}
