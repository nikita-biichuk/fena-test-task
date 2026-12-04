import type { CouponErrorCode, ReorderChange } from '@/entities/order';

const COUPON_REASONS: Record<CouponErrorCode, string> = {
  COUPON_UNKNOWN: 'it no longer exists',
  COUPON_EXPIRED: 'it has expired',
  COUPON_NOT_ASSIGNED: 'it is not available for your account',
  COUPON_NO_MATCHING_LINES: 'it does not apply to the items you can still buy',
  COUPON_EXHAUSTED: 'it has no redemptions left',
};

const REMOVED_REASONS = {
  not_sold: 'it is no longer sold',
  no_price: 'it is not sold in your currency',
  out_of_stock: 'it is out of stock',
} as const;

/** One plain sentence for each thing a reorder changed, so the customer knows what to check. */
export function reorderChangeMessage(change: ReorderChange): string {
  switch (change.kind) {
    case 'removed':
      return `${change.name} was left out because ${REMOVED_REASONS[change.reason]}.`;
    case 'reduced':
      return `${change.name}: only ${change.to} can be bought now (you had ${change.from}).`;
    case 'coupon_dropped':
      return `Coupon ${change.code} was not applied because ${COUPON_REASONS[change.reason]}.`;
  }
}
