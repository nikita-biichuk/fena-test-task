import { sql } from 'drizzle-orm';
import { coupons, type CouponRow } from './coupons.schema';

export interface CouponFacts extends CouponRow {
  expired: boolean;
}

export interface RedemptionCounts {
  reserved: number;
  consumed: number;
  released: number;
}

/** Judged by the database clock. */
export const EXPIRED = sql`${coupons.expiresAt} is not null and ${coupons.expiresAt} <= now()`;

/** The coupon columns both repositories read, with whether it has expired. */
export function couponFactsColumns() {
  return {
    id: coupons.id,
    code: coupons.code,
    discountPercentage: coupons.discountPercentage,
    category: coupons.category,
    expiresAt: coupons.expiresAt,
    maxRedemptions: coupons.maxRedemptions,
    createdAt: coupons.createdAt,
    updatedAt: coupons.updatedAt,
    expired: sql<boolean>`${EXPIRED}`,
  };
}
