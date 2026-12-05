import { NETWORK_ERROR_MESSAGE, isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';

/** What to tell someone when a checkout call failed. Server messages that name a product are kept. */
export function checkoutErrorMessage(error: unknown): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  if (isApiError(error) && error.status < 500) return error.message;
  return 'Something went wrong on our side. Try again in a moment.';
}
