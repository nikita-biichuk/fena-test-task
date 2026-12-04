import { z } from 'zod';
import { pageInfoShape, pagingQueryShape } from './admin';
import { COUNTRIES, CURRENCIES } from './customer';
import { COUPON_REDEMPTION_STATUSES } from './order';
import { PRODUCT_CATEGORIES } from './product';

/** A search box value: trimmed, and an empty one means no search. */
const searchText = z
  .string()
  .trim()
  .max(100)
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const person = z.object({ id: z.string(), name: z.string(), email: z.string() });

// ---------------------------------------------------------------------------------------------
// Customers

/** Stable error codes of the admin customer edit. */
export const ADMIN_CUSTOMER_ERROR_CODES = [
  'CUSTOMER_HAS_PENDING_ORDER',
  'CUSTOMER_EMAIL_TAKEN',
] as const;

/** One error code of the admin customer edit. */
export type AdminCustomerErrorCode = (typeof ADMIN_CUSTOMER_ERROR_CODES)[number];

/** The columns the customers list can sort by. */
export const ADMIN_CUSTOMER_SORTS = [
  'name',
  'email',
  'createdAt',
  'completedOrdersCount',
  'abandonedOrdersCount',
] as const;

/** One sort column of the customers list. */
export type AdminCustomerSort = (typeof ADMIN_CUSTOMER_SORTS)[number];

/** Query of the customers page: a search by name or email, filters by country and currency, a sort and a page. */
export const adminCustomerListQuerySchema = z.object({
  search: searchText,
  country: z.enum(COUNTRIES).optional(),
  currency: z.enum(CURRENCIES).optional(),
  sort: z.enum(ADMIN_CUSTOMER_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the customers query, after defaults. */
export type AdminCustomerListQuery = z.infer<typeof adminCustomerListQuerySchema>;

/** A customer as an admin sees it. `hasPendingOrder` is why country and currency may be locked. */
export const adminCustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  deliveryCountry: z.enum(COUNTRIES),
  orderCurrency: z.enum(CURRENCIES),
  completedOrdersCount: z.number().int().min(0),
  abandonedOrdersCount: z.number().int().min(0),
  hasPendingOrder: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Type of a customer for admins. */
export type AdminCustomer = z.infer<typeof adminCustomerSchema>;

/** Answer of the customers list. */
export const adminCustomerListResponseSchema = z.object({
  customers: z.array(adminCustomerSchema),
  ...pageInfoShape,
});

/** Type of the customers list answer. */
export type AdminCustomerListResponse = z.infer<typeof adminCustomerListResponseSchema>;

/** Body of a customer edit: name, email, delivery country and currency, any of them. */
export const updateCustomerRequestSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().min(3).max(254).pipe(z.email()),
    deliveryCountry: z.enum(COUNTRIES),
    orderCurrency: z.enum(CURRENCIES),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

/** Type of the customer edit body. */
export type UpdateCustomerRequest = z.infer<typeof updateCustomerRequestSchema>;

/** Answer of a customer read or edit. */
export const adminCustomerResponseSchema = z.object({ customer: adminCustomerSchema });

/** Type of the customer answer. */
export type AdminCustomerResponse = z.infer<typeof adminCustomerResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Products

/** Stable error codes of the admin product edit. */
export const ADMIN_PRODUCT_ERROR_CODES = ['PRODUCT_NAME_TAKEN'] as const;

/** One error code of the admin product edit. */
export type AdminProductErrorCode = (typeof ADMIN_PRODUCT_ERROR_CODES)[number];

/** The columns the products list can sort by. */
export const ADMIN_PRODUCT_SORTS = ['name', 'inStock', 'category', 'updatedAt'] as const;

/** One sort column of the products list. */
export type AdminProductSort = (typeof ADMIN_PRODUCT_SORTS)[number];

/** The category filter of the products list: a category, or `none` for products with no category. */
export const ADMIN_PRODUCT_CATEGORY_FILTERS = [...PRODUCT_CATEGORIES, 'none'] as const;

/** Query of the products page: a search by name, a category filter, a stock filter, a sort and a page. */
export const adminProductListQuerySchema = z.object({
  search: searchText,
  category: z.enum(ADMIN_PRODUCT_CATEGORY_FILTERS).optional(),
  /** `out` lists products with no stock left (zero or less). */
  stock: z.enum(['out']).optional(),
  sort: z.enum(ADMIN_PRODUCT_SORTS).default('name'),
  ...pagingQueryShape,
  dir: z.enum(['asc', 'desc']).default('asc'),
});

/** Type of the products query, after defaults. */
export type AdminProductListQuery = z.infer<typeof adminProductListQuerySchema>;

/**
 * A product as an admin sees it. `inStock` is what can still be sold: units held by pending
 * orders are already taken out of it. `heldByPendingOrders` only shows how many those are.
 */
export const adminProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  priceList: z.object({
    gbpMinor: z.number().int().min(0).optional(),
    eurMinor: z.number().int().min(0).optional(),
  }),
  inStock: z.number().int(),
  allowSellingWhenOutOfStock: z.boolean(),
  heldByPendingOrders: z.number().int().min(0),
  updatedAt: z.iso.datetime(),
});

/** Type of a product for admins. */
export type AdminProduct = z.infer<typeof adminProductSchema>;

/** Answer of the products list. */
export const adminProductListResponseSchema = z.object({
  products: z.array(adminProductSchema),
  ...pageInfoShape,
});

/** Type of the products list answer. */
export type AdminProductListResponse = z.infer<typeof adminProductListResponseSchema>;

/** Largest stock an admin may set. */
export const MAX_PRODUCT_STOCK = 10_000_000;

const priceMinor = z.number().int().min(0).max(100_000_000_000);

/**
 * Body of a product edit, any of: name, description, category, prices (`null` removes a price, so
 * the product is not sold in that currency), the absolute stock, and `allowSellingWhenOutOfStock`.
 */
export const updateProductRequestSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    shortDescription: z.string().trim().min(1).max(500),
    category: z.enum(PRODUCT_CATEGORIES).nullable(),
    priceList: z.strictObject({
      gbpMinor: priceMinor.nullable().optional(),
      eurMinor: priceMinor.nullable().optional(),
    }),
    inStock: z.number().int().min(0).max(MAX_PRODUCT_STOCK),
    allowSellingWhenOutOfStock: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

/** Type of the product edit body. */
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;

/** Answer of a product read or edit. */
export const adminProductResponseSchema = z.object({ product: adminProductSchema });

/** Type of the product answer. */
export type AdminProductResponse = z.infer<typeof adminProductResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Coupons

/** Stable error codes of the admin coupon actions. */
export const ADMIN_COUPON_ERROR_CODES = ['COUPON_CODE_TAKEN', 'COUPON_ALREADY_EXPIRED'] as const;

/** One error code of the admin coupon actions. */
export type AdminCouponErrorCode = (typeof ADMIN_COUPON_ERROR_CODES)[number];

/** The columns the coupons list can sort by. */
export const ADMIN_COUPON_SORTS = ['code', 'createdAt', 'discountPercentage', 'expiresAt'] as const;

/** One sort column of the coupons list. */
export type AdminCouponSort = (typeof ADMIN_COUPON_SORTS)[number];

/** Query of the coupons page: a search by code, an active or expired filter, a sort and a page. */
export const adminCouponListQuerySchema = z.object({
  search: searchText,
  status: z.enum(['active', 'expired']).optional(),
  sort: z.enum(ADMIN_COUPON_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the coupons query, after defaults. */
export type AdminCouponListQuery = z.infer<typeof adminCouponListQuerySchema>;

/** A coupon as an admin sees it, with how many customers hold it and how its redemptions stand. */
export const adminCouponSchema = z.object({
  id: z.string(),
  code: z.string(),
  discountPercentage: z.number().int().min(1).max(100),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  expiresAt: z.iso.datetime().nullable(),
  /** True when the expiry has passed, by the database clock. */
  expired: z.boolean(),
  maxRedemptions: z.number().int().min(1).nullable(),
  assignedCount: z.number().int().min(0),
  redemptions: z.object({
    reserved: z.number().int().min(0),
    consumed: z.number().int().min(0),
    released: z.number().int().min(0),
  }),
  createdAt: z.iso.datetime(),
});

/** Type of a coupon for admins. */
export type AdminCoupon = z.infer<typeof adminCouponSchema>;

/** Answer of the coupons list. */
export const adminCouponListResponseSchema = z.object({
  coupons: z.array(adminCouponSchema),
  ...pageInfoShape,
});

/** Type of the coupons list answer. */
export type AdminCouponListResponse = z.infer<typeof adminCouponListResponseSchema>;

/** Body of a coupon create: a code (kept upper case), the percentage, and optionally a category, an expiry and a redemption limit. */
export const createCouponRequestSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{2,39}$/, 'Use 3 to 40 letters, digits, - or _.')),
  discountPercentage: z.number().int().min(1).max(100),
  category: z.enum(PRODUCT_CATEGORIES).nullable().default(null),
  expiresAt: z.iso
    .datetime()
    .refine((value) => Date.parse(value) > Date.now(), 'Choose a time in the future.')
    .nullable()
    .default(null),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().default(null),
});

/** Type of the coupon create body, after defaults. */
export type CreateCouponRequest = z.infer<typeof createCouponRequestSchema>;

/** Most customers one assign request may name. */
export const MAX_COUPON_ASSIGN_BATCH = 50;

/** Body of a coupon assignment: the emails of the customers who may use it. */
export const assignCouponRequestSchema = z.strictObject({
  emails: z
    .array(z.string().trim().min(3).max(254).pipe(z.email()))
    .min(1)
    .max(MAX_COUPON_ASSIGN_BATCH),
});

/** Type of the coupon assignment body. */
export type AssignCouponRequest = z.infer<typeof assignCouponRequestSchema>;

/** One use of a coupon, with who and which order. */
export const adminCouponRedemptionSchema = z.object({
  id: z.string(),
  customer: person.nullable(),
  orderId: z.string(),
  status: z.enum(COUPON_REDEMPTION_STATUSES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Type of one coupon redemption for admins. */
export type AdminCouponRedemption = z.infer<typeof adminCouponRedemptionSchema>;

/** A coupon with the customers who hold it and its latest redemptions. */
export const adminCouponDetailSchema = z.object({
  coupon: adminCouponSchema,
  /** The most recently assigned first. At most `COUPON_DETAIL_CUSTOMER_LIMIT` (`coupon.assignedCount` is the total). */
  customers: z.array(person.extend({ assignedAt: z.iso.datetime() })),
  /** Newest first. At most `COUPON_DETAIL_REDEMPTION_LIMIT`. */
  redemptions: z.array(adminCouponRedemptionSchema),
});

/** Type of a coupon detail. */
export type AdminCouponDetail = z.infer<typeof adminCouponDetailSchema>;

/** How many redemptions a coupon detail lists at most. */
export const COUPON_DETAIL_REDEMPTION_LIMIT = 100;

/** How many holders a coupon detail lists at most. */
export const COUPON_DETAIL_CUSTOMER_LIMIT = 100;
