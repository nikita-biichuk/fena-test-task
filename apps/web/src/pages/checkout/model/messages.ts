import { isApiError } from '@/shared/api';

/** What to tell someone when a checkout call failed. Server messages that name a product are kept. */
export function checkoutErrorMessage(error: unknown): string {
  if (isApiError(error, 'RATE_LIMITED')) {
    return error.retryAfterSeconds
      ? `Too many attempts. Try again in ${error.retryAfterSeconds} seconds.`
      : 'Too many attempts. Try again in a minute.';
  }
  if (isApiError(error, 'NETWORK_ERROR')) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (isApiError(error) && error.status < 500) return error.message;
  return 'Something went wrong on our side. Try again in a moment.';
}
