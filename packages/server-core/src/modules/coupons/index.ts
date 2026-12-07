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
/** The 422 a coupon refusal throws, with its reason. */
export { CouponRejectedError } from './coupons.service';
/** The admin's coupon list, detail, create, expire and assign. */
export { CouponsAdminService } from './coupons-admin.service';
/** A coupon as the admin page shows it. */
export type { CouponRecord } from './coupons-admin.service';
/** A coupon with who holds it. */
export type { CouponDetail } from './coupons-admin.service';
