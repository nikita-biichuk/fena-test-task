import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { COUPON_REDEMPTION_STATUSES, PRODUCT_CATEGORIES } from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

/**
 * Discount coupons. `category` null applies to every line, otherwise only to lines of that
 * category. `expiresAt` null never expires. `maxRedemptions` null is unlimited.
 */
export const coupons = pgTable(
  'coupons',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    // Stored upper case, so the unique constraint is case insensitive.
    code: text('code').notNull().unique(),
    discountPercentage: integer('discount_percentage').notNull(),
    category: text('category'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    maxRedemptions: integer('max_redemptions'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    // The admin coupons list, one index per sort column, each ended by the ID (the keyset tie break). A coupon that never expires sorts as `infinity`.
    index('coupons_code_idx').on(t.code, t.id),
    index('coupons_created_idx').on(t.createdAt, t.id),
    index('coupons_discount_idx').on(t.discountPercentage, t.id),
    index('coupons_expires_idx').on(sql`coalesce(${t.expiresAt}, 'infinity'::timestamptz)`, t.id),
    check('coupons_code_upper_check', sql`${t.code} = upper(${t.code})`),
    check(
      'coupons_discount_check',
      sql`${t.discountPercentage} >= 1 and ${t.discountPercentage} <= 100`,
    ),
    check(
      'coupons_category_check',
      sql`${t.category} is null or ${inList(t.category, PRODUCT_CATEGORIES)}`,
    ),
    check(
      'coupons_max_redemptions_check',
      sql`${t.maxRedemptions} is null or ${t.maxRedemptions} > 0`,
    ),
  ],
);

/** Which customer may use which coupon. The customer is a plain ID: customers live in their own module. */
export const customerCoupons = pgTable(
  'customer_coupons',
  {
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    primaryKey({ columns: [t.couponId, t.customerId] }),
    index('customer_coupons_customer_idx').on(t.customerId),
  ],
);

/**
 * One use of a coupon by one order (an order holds at most one coupon, so `orderId` is unique).
 * `reserved` and `consumed` count against `maxRedemptions`, `released` does not.
 */
export const couponRedemptions = pgTable(
  'coupon_redemptions',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    couponId: uuid('coupon_id')
      .notNull()
      .references(() => coupons.id),
    customerId: uuid('customer_id').notNull(),
    orderId: uuid('order_id').notNull().unique(),
    status: text('status').notNull().default('reserved'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    index('coupon_redemptions_coupon_status_idx').on(t.couponId, t.status),
    // The redemptions of one coupon, newest first, ID as the keyset tie break.
    index('coupon_redemptions_coupon_created_idx').on(t.couponId, t.createdAt, t.id),
    check('coupon_redemptions_status_check', inList(t.status, COUPON_REDEMPTION_STATUSES)),
  ],
);

/** A stored coupon redemption row. */
export type RedemptionRow = typeof couponRedemptions.$inferSelect;

/** A stored coupon row. */
export type CouponRow = typeof coupons.$inferSelect;
