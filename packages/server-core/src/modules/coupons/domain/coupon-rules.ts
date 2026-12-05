import type { CouponErrorCode, ProductCategory } from '@fena-test-task/shared';

export interface CouponCheck {
  coupon: {
    category: ProductCategory | null;
    maxRedemptions: number | null;
    expired: boolean;
  } | null;
  assignedToCustomer: boolean;
  lineCategories: readonly (ProductCategory | null)[];
  activeRedemptions: number;
}

export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

export function couponMatchesAnyLine(
  category: ProductCategory | null,
  lineCategories: readonly (ProductCategory | null)[],
): boolean {
  return category === null ? lineCategories.length > 0 : lineCategories.includes(category);
}

/**
 * Assignment is checked before expiry, so a customer who does not hold a coupon learns nothing else
 * about it.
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
