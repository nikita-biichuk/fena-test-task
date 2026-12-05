import { COUPON_ERROR_CODES, type CouponErrorCode } from '@/entities/order';
import { isApiError } from '@/shared/api';

/** True when the server refused because of the coupon, not because of the cart or the network. */
export const isCouponError = (error: unknown): boolean =>
  isApiError(error) &&
  (COUPON_ERROR_CODES as readonly string[]).includes(error.code as CouponErrorCode);
