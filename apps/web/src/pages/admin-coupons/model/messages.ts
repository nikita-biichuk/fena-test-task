import { isApiError } from '@/shared/api';

/** What to tell an admin when a coupon action did not go through. */
export function couponErrorMessage(error: unknown): string {
  if (isApiError(error, 'COUPON_CODE_TAKEN')) return 'A coupon with this code already exists.';
  if (isApiError(error, 'COUPON_ALREADY_EXPIRED')) {
    return 'This coupon has already expired. The page was refreshed.';
  }
  if (isApiError(error) && error.status === 404) return 'This coupon no longer exists.';
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return 'Your admin session ended. Log in again.';
  }
  if (isApiError(error, 'VALIDATION_FAILED')) return error.message;
  if (isApiError(error, 'NETWORK_ERROR')) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  return 'Something went wrong on our side. Try again in a moment.';
}
