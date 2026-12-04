import { isApiError } from '@/shared/api';

/** What to tell someone whose login link request failed. */
export function requestErrorMessage(error: unknown): string {
  if (isApiError(error, 'RATE_LIMITED')) {
    const minutes = error.retryAfterSeconds
      ? Math.max(1, Math.ceil(error.retryAfterSeconds / 60))
      : null;
    return minutes
      ? `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
      : 'Too many attempts. Try again later.';
  }
  if (isApiError(error, 'NETWORK_ERROR')) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  return 'We could not send the link. Try again in a moment.';
}
