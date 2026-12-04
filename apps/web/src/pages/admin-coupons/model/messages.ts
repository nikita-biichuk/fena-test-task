import { commonApiErrorMessage, isApiError } from '@/shared/api';

/** What to tell an admin when a coupon action did not go through. */
export function couponErrorMessage(error: unknown): string {
  if (isApiError(error, 'COUPON_CODE_TAKEN')) return 'A coupon with this code already exists.';
  if (isApiError(error, 'COUPON_ALREADY_EXPIRED')) {
    return 'This coupon has already expired. The page was refreshed.';
  }
  if (isApiError(error, 'VALIDATION_FAILED')) return error.message;
  return commonApiErrorMessage(error, { notFound: 'This coupon no longer exists.' });
}
