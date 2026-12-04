// Public surface of the coupons module.
/** Coupons module. */
export { CouponsModule } from './coupons.module';
/** Checks a coupon for a customer and cart, and reserves redemptions. */
export { CouponsService } from './coupons.service';
/** A coupon that may be used for an order. */
export type { UsableCoupon } from './coupons.service';
/** Upserts the seed coupons and assigns them to the seed customers. */
export { seedCoupons } from './coupons.seed';
/** Emails of the seed customers the coupon seed assigns coupons to. */
export { COUPON_SEED_CUSTOMER_EMAILS } from './coupons.seed';
/** Normalises a coupon code the way codes are stored. */
export { normalizeCouponCode } from './domain/coupon-rules';
