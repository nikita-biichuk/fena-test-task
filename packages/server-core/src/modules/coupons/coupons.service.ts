import { Injectable } from '@nestjs/common';
import type { CouponErrorCode, ProductCategory } from '@fena-test-task/shared';
import { UnprocessableError } from '../errors';
import { CouponsRepository } from './coupons.repository';
import { couponRefusal, normalizeCouponCode } from './domain/coupon-rules';

/** A coupon that may be used for an order: what pricing needs, and what the order snapshots. */
export interface UsableCoupon {
  id: string;
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
}

/** What `CouponsService.use` needs to judge a coupon. */
export interface CouponUseRequest {
  customerId: string;
  code: string;
  /** The category of each cart line. */
  lineCategories: readonly (ProductCategory | null)[];
  /** Lock the coupon row until the transaction ends. Placing an order does, a quote does not. */
  lock: boolean;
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

/** Coupons, who may use them and how often they were used. */
@Injectable()
export class CouponsService {
  constructor(private readonly repository: CouponsRepository) {}

  /**
   * Checks that this customer may use this coupon on this cart and returns it, or throws
   * `CouponRejectedError` with the specific reason. With `lock` the coupon row is locked, so the
   * redemption count read here stays true until the caller's transaction ends.
   */
  async use(request: CouponUseRequest): Promise<UsableCoupon> {
    const found = await this.repository.findByCode(normalizeCouponCode(request.code), request.lock);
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
    if (refusal || !found) throw new CouponRejectedError(refusal ?? 'COUPON_UNKNOWN');
    return {
      id: found.id,
      code: found.code,
      discountPercentage: found.discountPercentage,
      category: found.category as ProductCategory | null,
    };
  }

  /** Holds one redemption of the coupon for a pending order. Call inside the order's transaction. */
  async reserve(input: { couponId: string; customerId: string; orderId: string }): Promise<void> {
    await this.repository.insertReserved(input);
  }

  /** Marks the order's reserved redemption as used, because the order was paid. Safe to repeat. */
  consumeForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'consumed');
  }

  /** Gives the order's reserved redemption back, because the order expired. Safe to repeat. */
  releaseForOrder(orderId: string): Promise<boolean> {
    return this.repository.settleReserved(orderId, 'released');
  }
}
