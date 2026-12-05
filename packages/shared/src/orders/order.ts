import { z } from 'zod';
import { COUNTRIES, CURRENCIES } from '../catalog/customer';
import { PRODUCT_CATEGORIES } from '../catalog/product';

/** Payment status of an order: `refunded` is set when a full refund completes. It is the one "order status" of the brief. */
export const ORDER_PAYMENT_STATUSES = ['pending', 'paid', 'expired', 'refunded'] as const;

/** One payment status of an order. */
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

/** Most distinct products one order may hold. */
export const MAX_ORDER_LINES = 50;

/** Name of the header that carries the private order token (never put it in a query string). */
export const ORDER_TOKEN_HEADER = 'x-order-token';

/** The coupon error codes, which the checkout shows next to the coupon field. */
export const COUPON_ERROR_CODES = [
  'COUPON_UNKNOWN',
  'COUPON_EXPIRED',
  'COUPON_NOT_ASSIGNED',
  'COUPON_NO_MATCHING_LINES',
  'COUPON_EXHAUSTED',
] as const;

/** Stable error codes of the ordering flow. Web and tests depend on them. */
export const ORDER_ERROR_CODES = [
  'CUSTOMER_NOT_FOUND',
  'PRODUCT_NOT_FOUND',
  'PRICE_UNAVAILABLE',
  'OUT_OF_STOCK',
  'QUOTE_CHANGED',
  'ORDER_NOT_EXPIRED',
  'CUSTOMER_CHANGED',
  ...COUPON_ERROR_CODES,
] as const;

/** One error code of the ordering flow. */
export type OrderErrorCode = (typeof ORDER_ERROR_CODES)[number];

/** One reason a coupon was refused. */
export type CouponErrorCode = (typeof COUPON_ERROR_CODES)[number];

/** One cart line as the client sends it. Prices are never sent. */
export const orderItemInputSchema = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1).max(999),
});

/** Type of one cart line sent to the quote or order endpoint. */
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

/** Schema of the cart the browser keeps: lines of product and quantity, never prices. */
export const cartLinesSchema = z.array(orderItemInputSchema).max(MAX_ORDER_LINES);

const orderItemsSchema = cartLinesSchema
  .min(1)
  .refine(
    (items) => new Set(items.map((item) => item.productId)).size === items.length,
    'Each product may appear once. Change its quantity instead.',
  );

const emailInput = z.string().trim().min(3).max(254).pipe(z.email());
const couponCodeInput = z.string().trim().min(1).max(40);

/** Body of the checkout email lookup. */
export const customerLookupRequestSchema = z.object({ email: emailInput });

/** Type of the checkout email lookup body. */
export type CustomerLookupRequest = z.infer<typeof customerLookupRequestSchema>;

/** What the lookup tells a guest about a found customer: only what prices depend on. */
export const customerLookupResponseSchema = z.object({
  orderCurrency: z.enum(CURRENCIES),
  deliveryCountry: z.enum(COUNTRIES),
});

/** Type of the checkout email lookup answer. */
export type CustomerLookupResponse = z.infer<typeof customerLookupResponseSchema>;

/**
 * Body of the quote request. A logged in customer sends only items and a coupon. A guest sends the
 * email of an existing customer, or just a `country` for a price preview with no coupon.
 */
export const quoteRequestSchema = z.object({
  email: emailInput.optional(),
  country: z.enum(COUNTRIES).optional(),
  items: orderItemsSchema,
  couponCode: couponCodeInput.optional(),
});

/** Type of the quote request. */
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

/** Body of the place order request: the same as a quote, plus the fingerprint the customer confirmed. */
export const placeOrderRequestSchema = z.object({
  email: emailInput.optional(),
  items: orderItemsSchema,
  couponCode: couponCodeInput.optional(),
  fingerprint: z.string().length(64),
});

/** Type of the place order request. */
export type PlaceOrderRequest = z.infer<typeof placeOrderRequestSchema>;

const minor = z.number().int().min(0);

/** The amounts of one priced line. The line total is authoritative. */
export const pricedLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  /** Unit price excluding VAT. */
  unitPriceMinor: minor,
  quantity: z.number().int().min(1),
  /** Unit price times quantity, before the discount. */
  subtotalMinor: minor,
  discountMinor: minor,
  netMinor: minor,
  vatMinor: minor,
  totalMinor: minor,
});

/** Type of one priced line. */
export type PricedLine = z.infer<typeof pricedLineSchema>;

/** The totals every priced order shares: subtotal, discount, net, VAT and total. */
export const orderTotalsSchema = z.object({
  subtotalMinor: minor,
  discountMinor: minor,
  netMinor: minor,
  vatMinor: minor,
  totalMinor: minor,
});

/** Type of the order totals. */
export type OrderTotals = z.infer<typeof orderTotalsSchema>;

/** The coupon an order used: what the customer sees. */
export const appliedCouponSchema = z.object({
  code: z.string(),
  discountPercentage: z.number().int().min(1).max(100),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
});

/** Type of the coupon an order used. */
export type AppliedCoupon = z.infer<typeof appliedCouponSchema>;

const pricedOrderSchema = orderTotalsSchema.extend({
  currency: z.enum(CURRENCIES),
  country: z.enum(COUNTRIES),
  vatRatePercent: z.number().min(0).max(100),
  coupon: appliedCouponSchema.nullable(),
  lines: z.array(pricedLineSchema),
});

/** A priced cart: what the customer confirms before an order is placed. */
export const quoteSchema = pricedOrderSchema.extend({
  /** Hash of the lines, quantities, unit prices, VAT rate, coupon, discount and total. */
  fingerprint: z.string().length(64),
});

/** Type of a quote. */
export type Quote = z.infer<typeof quoteSchema>;

/** A stored order with its snapshots, as the customer sees it. */
export const orderSchema = pricedOrderSchema.extend({
  id: z.string(),
  status: z.enum(ORDER_PAYMENT_STATUSES),
  email: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  /** The server's clock when the answer was made, so the countdown never trusts the browser clock. */
  serverTime: z.iso.datetime(),
});

/** Type of an order. */
export type Order = z.infer<typeof orderSchema>;

/** Answer of placing an order. The access token is shown once and only its hash is stored. */
export const placeOrderResponseSchema = z.object({
  order: orderSchema,
  accessToken: z.string(),
});

/** Type of the place order answer. */
export type PlaceOrderResponse = z.infer<typeof placeOrderResponseSchema>;

/** One row of "My orders". */
export const orderSummarySchema = z.object({
  id: z.string(),
  status: z.enum(ORDER_PAYMENT_STATUSES),
  currency: z.enum(CURRENCIES),
  totalMinor: minor,
  itemCount: z.number().int().min(1),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

/** Type of one row of "My orders". */
export type OrderSummary = z.infer<typeof orderSummarySchema>;

/** How many rows one page of a customer's own list (My orders, My payments, My refunds) holds. */
export const CUSTOMER_LIST_PAGE_SIZE = 50;

/**
 * Cuts the rows read for one page of a customer's own list (the repository reads one more than
 * the page size) down to the page, and says whether older rows exist beyond it.
 */
export function takePage<T>(rows: readonly T[], size = CUSTOMER_LIST_PAGE_SIZE) {
  return { items: rows.slice(0, size), hasMore: rows.length > size };
}

/**
 * Query of the customer's own lists (My orders, My payments, My refund requests): the page, 50
 * rows each, newest first. No `page` is the first.
 */
export const customerListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

/** Type of the customer's own list query. */
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;

/** Answer of the "My orders" list, newest first. */
export const orderListResponseSchema = z.object({
  orders: z.array(orderSummarySchema),
  /** True when older orders exist beyond this page (ask for the next `page`). */
  hasMore: z.boolean(),
  serverTime: z.iso.datetime(),
});

/** Type of the "My orders" answer. */
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;

/** Where a coupon redemption stands: held by a pending order, used by a paid one, or given back. */
export const COUPON_REDEMPTION_STATUSES = ['reserved', 'consumed', 'released'] as const;

/** One coupon redemption status. */
export type CouponRedemptionStatus = (typeof COUPON_REDEMPTION_STATUSES)[number];

/** A short, readable order number: the first 8 characters of its ID. Shown on screen and in emails. */
export function orderReference(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}
