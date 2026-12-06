import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  COUNTRIES,
  CURRENCIES,
  ORDER_PAYMENT_STATUSES,
  PRODUCT_CATEGORIES,
} from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

const amount = (name: string) => bigint(name, { mode: 'number' }).notNull();

// Amounts, the VAT rate and the coupon are snapshots taken at placement and never
// recalculated; the customer is a plain ID; the private link token is stored only as a hash.
export const orders = pgTable(
  'orders',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    customerId: uuid('customer_id').notNull(),
    customerEmail: text('customer_email').notNull(),
    currency: text('currency').notNull(),
    deliveryCountry: text('delivery_country').notNull(),
    vatRatePercent: numeric('vat_rate_percent', { precision: 5, scale: 2 }).notNull(),
    // The coupon's ID, a plain ID like the code beside it (coupons live in their own module), so
    // the admin can list the orders of one coupon without reading the redemptions table.
    couponId: uuid('coupon_id'),
    couponCode: text('coupon_code'),
    couponDiscountPercentage: integer('coupon_discount_percentage'),
    couponCategory: text('coupon_category'),
    subtotalMinor: amount('subtotal_minor'),
    discountMinor: amount('discount_minor'),
    netMinor: amount('net_minor'),
    vatMinor: amount('vat_minor'),
    totalMinor: amount('total_minor'),
    paymentStatus: text('payment_status').notNull().default('pending'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    /** The refund window counts from it. Set exactly while the order is `paid` or `refunded`. */
    paidAt: timestamp('paid_at', { withTimezone: true }),
    accessTokenHash: text('access_token_hash').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    // My orders: one customer's orders newest first, ID as the keyset tie break.
    index('orders_customer_created_idx').on(t.customerId, t.createdAt, t.id),
    // The admin orders list: one index per sort column, each ended by the ID (the keyset tie
    // break). `created_at` also serves the dashboard windows.
    index('orders_created_idx').on(t.createdAt, t.id),
    index('orders_total_idx').on(t.totalMinor, t.id),
    index('orders_status_idx').on(t.paymentStatus, t.id),
    index('orders_currency_idx').on(t.currency, t.id),
    index('orders_status_created_idx').on(t.paymentStatus, t.createdAt, t.id),
    // The "completed" filter (paid or refunded, which is every row with a `paid_at`).
    index('orders_completed_created_idx')
      .on(t.createdAt, t.id)
      .where(sql`${t.paymentStatus} in ('paid', 'refunded')`),
    index('orders_coupon_created_idx')
      .on(t.couponId, t.createdAt, t.id)
      .where(sql`${t.couponId} is not null`),
    index('orders_paid_at_idx')
      .on(t.paidAt)
      .where(sql`${t.paidAt} is not null`),
    index('orders_pending_expiry_idx')
      .on(t.expiresAt)
      .where(sql`${t.paymentStatus} = 'pending'`),
    check('orders_currency_check', inList(t.currency, CURRENCIES)),
    check('orders_country_check', inList(t.deliveryCountry, COUNTRIES)),
    check('orders_status_check', inList(t.paymentStatus, ORDER_PAYMENT_STATUSES)),
    check(
      'orders_paid_at_check',
      sql`(${t.paymentStatus} in ('paid', 'refunded')) = (${t.paidAt} is not null)`,
    ),
    check('orders_vat_rate_check', sql`${t.vatRatePercent} >= 0 and ${t.vatRatePercent} <= 100`),
    check(
      'orders_coupon_check',
      sql`(${t.couponCode} is null) = (${t.couponDiscountPercentage} is null)`,
    ),
    check(
      'orders_coupon_category_check',
      sql`${t.couponCategory} is null or ${inList(t.couponCategory, PRODUCT_CATEGORIES)}`,
    ),
    check(
      'orders_amounts_check',
      sql`${t.subtotalMinor} >= 0 and ${t.discountMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor} and ${t.netMinor} = ${t.subtotalMinor} - ${t.discountMinor} and ${t.vatMinor} >= 0 and ${t.totalMinor} = ${t.netMinor} + ${t.vatMinor}`,
    ),
  ],
);

/** The product name, price and amounts are copied at order time. */
export const orderLines = pgTable(
  'order_lines',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    /** Cart order, so the order page lists lines the way the customer saw them. */
    position: smallint('position').notNull(),
    /** A plain ID: products live in their own module and can be edited later. */
    productId: uuid('product_id').notNull(),
    productName: text('product_name').notNull(),
    category: text('category'),
    icon: text('icon'),
    unitPriceMinor: amount('unit_price_minor'),
    quantity: integer('quantity').notNull(),
    subtotalMinor: amount('subtotal_minor'),
    discountMinor: amount('discount_minor'),
    netMinor: amount('net_minor'),
    vatMinor: amount('vat_minor'),
    totalMinor: amount('total_minor'),
  },
  (t) => [
    unique('order_lines_order_product_unique').on(t.orderId, t.productId),
    // The admin orders list of one product: the lines of it, then their orders.
    index('order_lines_product_order_idx').on(t.productId, t.orderId),
    check('order_lines_quantity_check', sql`${t.quantity} >= 1`),
    check(
      'order_lines_category_check',
      sql`${t.category} is null or ${inList(t.category, PRODUCT_CATEGORIES)}`,
    ),
    check(
      'order_lines_amounts_check',
      sql`${t.unitPriceMinor} >= 0 and ${t.subtotalMinor} = ${t.unitPriceMinor} * ${t.quantity} and ${t.discountMinor} >= 0 and ${t.discountMinor} <= ${t.subtotalMinor} and ${t.netMinor} = ${t.subtotalMinor} - ${t.discountMinor} and ${t.vatMinor} >= 0 and ${t.totalMinor} = ${t.netMinor} + ${t.vatMinor}`,
    ),
  ],
);

export type OrderRow = typeof orders.$inferSelect;

export type OrderLineRow = typeof orderLines.$inferSelect;
