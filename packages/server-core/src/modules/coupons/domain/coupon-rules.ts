import type { CouponErrorCode, ProductCategory } from '@fena-test-task/shared';

/** What the rules need to know about a coupon and the cart it would apply to. */
export interface CouponCheck {
  /** `null` when no coupon has this code. */
  coupon: {
    category: ProductCategory | null;
    maxRedemptions: number | null;
    /** Judged by the database clock. */
    expired: boolean;
  } | null;
  assignedToCustomer: boolean;
  /** The category of each cart line. */
  lineCategories: readonly (ProductCategory | null)[];
  /** Redemptions that are reserved or consumed. */
  activeRedemptions: number;
}

/** Trims and upper cases a coupon code, the way codes are stored. */
export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

/** True when the coupon applies to at least one line: no category means every line. */
export function couponMatchesAnyLine(
  category: ProductCategory | null,
  lineCategories: readonly (ProductCategory | null)[],
): boolean {
  return category === null ? lineCategories.length > 0 : lineCategories.includes(category);
}

/**
 * Why a coupon cannot be used, or `null` when it can. Assignment is checked before expiry, so a
 * customer who does not hold a coupon learns nothing else about it.
 */
export function couponRefusal(check: CouponCheck): CouponErrorCode | null {
  const { coupon } = check;
  if (!coupon) return 'COUPON_UNKNOWN';
  if (!check.assignedToCustomer) return 'COUPON_NOT_ASSIGNED';
  if (coupon.expired) return 'COUPON_EXPIRED';
  if (!couponMatchesAnyLine(coupon.category, check.lineCategories)) {
    return 'COUPON_NO_MATCHING_LINES';
  }
  if (coupon.maxRedemptions !== null && check.activeRedemptions >= coupon.maxRedemptions) {
    return 'COUPON_EXHAUSTED';
  }
  return null;
}
