import { Injectable } from '@nestjs/common';
import { type CouponErrorCode, type ProductCategory } from '@fena-test-task/shared';
import { UnprocessableError } from '../../infrastructure/errors';
import { CouponsRepository } from './coupons.repository';
import { couponRefusal, normalizeCouponCode } from './domain/coupon-rules';

export interface UsableCoupon {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
}

interface CouponUseRequest {
  customerId: string;
  code: string;
  lineCategories: readonly (ProductCategory | null)[];
  /** Placing an order locks the coupon row, a quote does not. */
  lock: boolean;
  /** A guest who only named the customer's email gets "unknown" for "not assigned" (no probing). */
  guest?: boolean;
}

const REFUSAL_MESSAGES: Record<CouponErrorCode, string> = {
  COUPON_UNKNOWN: 'This coupon code does not exist.',
  COUPON_NOT_ASSIGNED: 'This coupon is not available for your account.',
  COUPON_EXPIRED: 'This coupon has expired.',
  COUPON_NO_MATCHING_LINES: 'This coupon does not apply to any item in your cart.',
  COUPON_EXHAUSTED: 'This coupon has no redemptions left.',
};

/** 422 with a specific coupon code, so the checkout can say exactly why. */
export class CouponRejectedError extends UnprocessableError {
  constructor(readonly reason: CouponErrorCode) {
    super(REFUSAL_MESSAGES[reason], { code: reason });
  }
}

/** The order-facing rules: check a coupon for a customer and cart, reserve, consume and release redemptions. */
@Injectable()
export class CouponsService {
  constructor(private readonly repository: CouponsRepository) {}

  // With `lock` the coupon row stays locked, so the redemption
  // count read here holds until the caller's transaction ends.
  async use(request: CouponUseRequest): Promise<UsableCoupon> {
    const code = normalizeCouponCode(request.code);
    let found = await this.repository.findByCode(code, false);
    // Only a coupon with a redemption limit has a count to protect. An unlimited one is read
    // without a lock, so a code sent to everyone does not queue every checkout on one row.
    if (found && request.lock && found.maxRedemptions !== null) {
      found = await this.repository.findByCode(code, true);
    }
    const refusal = couponRefusal({
      coupon: found
        ? {
            category: found.category as ProductCategory | null,
            maxRedemptions: found.maxRedemptions,
            expired: found.expired,
          }
        : null,
      assignedToCustomer: found
        ? await this.repository.isAssigned(found.id, request.customerId)
        : false,
      lineCategories: request.lineCategories,
      activeRedemptions: found ? await this.repository.countActiveRedemptions(found.id) : 0,
    });
    if (refusal || !found) {
      const hidden = request.guest && refusal === 'COUPON_NOT_ASSIGNED';
      throw new CouponRejectedError(hidden ? 'COUPON_UNKNOWN' : (refusal ?? 'COUPON_UNKNOWN'));
    }
    return {
      id: found.id,
      code: found.code,
      discountPercentage: found.discountPercentage,
      category: found.category as ProductCategory | null,
    };
  }

  /** Call inside the order's transaction. */
  async reserve(input: { couponId: string; customerId: string; orderId: string }): Promise<void> {
    await this.repository.insertReserved(input);
  }

  /** Call inside the transaction of an account deletion; redemptions of past orders stay as records. */
  removeAssignmentsOf(customerId: string): Promise<number> {
    return this.repository.removeAssignmentsOf(customerId);
  }

  /** Safe to repeat. */
  consumeForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'consumed');
  }

  /** Safe to repeat. */
  releaseForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'released');
  }
}
