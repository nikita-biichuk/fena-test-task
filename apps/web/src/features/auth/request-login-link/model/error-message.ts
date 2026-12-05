import { NETWORK_ERROR_MESSAGE, isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';

/** What to tell someone whose login link request failed. */
export function requestErrorMessage(error: unknown): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  return 'We could not send the link. Try again in a moment.';
}
