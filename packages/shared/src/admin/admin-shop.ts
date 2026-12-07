import { z } from 'zod';
import { searchText } from '../common/paging';
import { adminPersonSchema } from './admin';
import { idFilter } from '../common/ids';
import { COUNTRIES, CURRENCIES } from '../common/market';
import {
  CUSTOMER_STATE_ERROR_CODES,
  CUSTOMER_STATUSES,
  EMAIL_MAX_LENGTH,
  customerEditFields,
} from '../catalog/customer';
import { COUPON_REDEMPTION_STATUSES } from '../orders/order';
import {
  SORT_DIRECTIONS,
  cursorQueryShape,
  listPageSchema,
  pagingQueryShape,
} from '../common/paging';
import { PRODUCT_CATEGORIES } from '../catalog/product';
import { productIconKeySchema, storedProductIconSchema } from '../catalog/product-icon';

/** Stable error codes of the admin customer edit. */
export const ADMIN_CUSTOMER_ERROR_CODES = [
  ...CUSTOMER_STATE_ERROR_CODES,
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

/** Query of the customers page: one customer by ID, search, status, country and currency filters, sort and cursor. */
export const adminCustomerListQuerySchema = z.object({
  id: idFilter,
  search: searchText,
  status: z.enum(CUSTOMER_STATUSES).optional(),
  country: z.enum(COUNTRIES).optional(),
  currency: z.enum(CURRENCIES).optional(),
  sort: z.enum(ADMIN_CUSTOMER_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the customers query, after defaults. */
export type AdminCustomerListQuery = z.infer<typeof adminCustomerListQuerySchema>;

/**
 * A customer as an admin sees it. `hasPendingOrder` is why country and currency may be locked;
 * `suspensionReason` and `suspendedAt` are set only while the account is suspended.
 */
export const adminCustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  status: z.enum(CUSTOMER_STATUSES),
  suspensionReason: z.string().nullable(),
  suspendedAt: z.iso.datetime().nullable(),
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
export const adminCustomerListResponseSchema = listPageSchema(adminCustomerSchema);

/** Type of the customers list answer. */
export type AdminCustomerListResponse = z.infer<typeof adminCustomerListResponseSchema>;

/** Body of a customer edit: name, email, delivery country and currency, any of them. */
export const updateCustomerRequestSchema = z
  .strictObject(customerEditFields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

/** Type of the customer edit body. */
export type UpdateCustomerRequest = z.infer<typeof updateCustomerRequestSchema>;

/** Longest reason an admin may give for a suspension. */
export const SUSPENSION_REASON_MAX_LENGTH = 500;

/** Body of a suspension: the reason is required and stays on the account until it is lifted. */
export const suspendCustomerRequestSchema = z.strictObject({
  reason: z.string().trim().min(1).max(SUSPENSION_REASON_MAX_LENGTH),
});

/** Type of the suspension body. */
export type SuspendCustomerRequest = z.infer<typeof suspendCustomerRequestSchema>;

/** Answer of a customer read, edit, suspension, lifting of a suspension or deletion. */
export const adminCustomerResponseSchema = z.object({ customer: adminCustomerSchema });

/** Type of the customer answer. */
export type AdminCustomerResponse = z.infer<typeof adminCustomerResponseSchema>;

/** Stable error codes of the admin product create and edit. */
export const ADMIN_PRODUCT_ERROR_CODES = ['PRODUCT_NAME_TAKEN'] as const;

/** One error code of the admin product create and edit. */
export type AdminProductErrorCode = (typeof ADMIN_PRODUCT_ERROR_CODES)[number];

/** The columns the products list can sort by. */
export const ADMIN_PRODUCT_SORTS = ['name', 'inStock', 'category', 'updatedAt'] as const;

/** One sort column of the products list. */
export type AdminProductSort = (typeof ADMIN_PRODUCT_SORTS)[number];

/** Category filter of the products list: a category, or `none` for products without one. */
export const ADMIN_PRODUCT_CATEGORY_FILTERS = [...PRODUCT_CATEGORIES, 'none'] as const;

/** Query of the products page: one product by ID, name search, category and stock filters, sort and cursor. */
export const adminProductListQuerySchema = z.object({
  id: idFilter,
  search: searchText,
  category: z.enum(ADMIN_PRODUCT_CATEGORY_FILTERS).optional(),
  /** `out` lists products with no stock left (zero or less). */
  stock: z.enum(['out']).optional(),
  sort: z.enum(ADMIN_PRODUCT_SORTS).default('name'),
  ...pagingQueryShape,
  dir: z.enum(SORT_DIRECTIONS).default('asc'),
});

/** Type of the products query, after defaults. */
export type AdminProductListQuery = z.infer<typeof adminProductListQuerySchema>;

/** A product for an admin: `inStock` excludes units pending orders hold (`heldByPendingOrders`). */
export const adminProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  icon: storedProductIconSchema,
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
export const adminProductListResponseSchema = listPageSchema(adminProductSchema);

/** Type of the products list answer. */
export type AdminProductListResponse = z.infer<typeof adminProductListResponseSchema>;

/** Largest stock an admin may set. */
export const MAX_PRODUCT_STOCK = 10_000_000;

const priceMinor = z.number().int().min(0).max(100_000_000_000);

/** Message for a product body that carries no price in any currency. */
export const PRODUCT_PRICE_REQUIRED_MESSAGE = 'A product needs a price in at least one currency.';

// The rules a product create and a product edit both hold; each body adds its own defaults.
const productFieldRules = {
  name: z.string().trim().min(1).max(120),
  shortDescription: z.string().trim().min(1).max(500),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  icon: productIconKeySchema.nullable(),
  inStock: z.number().int().min(0).max(MAX_PRODUCT_STOCK),
};

/** Body of a product edit: a `null` price removes it, `inStock` is the absolute stock. */
export const updateProductRequestSchema = z
  .strictObject({
    ...productFieldRules,
    priceList: z.strictObject({
      gbpMinor: priceMinor.nullable().optional(),
      eurMinor: priceMinor.nullable().optional(),
    }),
    allowSellingWhenOutOfStock: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Send at least one field to change.');

/** Type of the product edit body. */
export type UpdateProductRequest = z.infer<typeof updateProductRequestSchema>;

/** Body of a product create: at least one price, no category or icon by default. */
export const createProductRequestSchema = z
  .strictObject({
    ...productFieldRules,
    category: productFieldRules.category.default(null),
    icon: productFieldRules.icon.default(null),
    priceList: z.strictObject({
      gbpMinor: priceMinor.nullish(),
      eurMinor: priceMinor.nullish(),
    }),
    allowSellingWhenOutOfStock: z.boolean().default(false),
  })
  .refine((body) => body.priceList.gbpMinor != null || body.priceList.eurMinor != null, {
    path: ['priceList'],
    message: PRODUCT_PRICE_REQUIRED_MESSAGE,
  });

/** Type of the product create body, after defaults. */
export type CreateProductRequest = z.infer<typeof createProductRequestSchema>;

/** Answer of a product read or edit. */
export const adminProductResponseSchema = z.object({ product: adminProductSchema });

/** Type of the product answer. */
export type AdminProductResponse = z.infer<typeof adminProductResponseSchema>;

/** Stable error codes of the admin coupon actions. */
export const ADMIN_COUPON_ERROR_CODES = ['COUPON_CODE_TAKEN', 'COUPON_ALREADY_EXPIRED'] as const;

/** One error code of the admin coupon actions. */
export type AdminCouponErrorCode = (typeof ADMIN_COUPON_ERROR_CODES)[number];

/** The columns the coupons list can sort by. */
export const ADMIN_COUPON_SORTS = ['code', 'createdAt', 'discountPercentage', 'expiresAt'] as const;

/** One sort column of the coupons list. */
export type AdminCouponSort = (typeof ADMIN_COUPON_SORTS)[number];

/** Query of the coupons page: code search, active or expired filter, sort and cursor. */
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
export const adminCouponListResponseSchema = listPageSchema(adminCouponSchema);

/** Type of the coupons list answer. */
export type AdminCouponListResponse = z.infer<typeof adminCouponListResponseSchema>;

/** Body of a coupon create: an upper cased code, percentage, optional category, expiry, limit. */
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
    .array(z.string().trim().min(3).max(EMAIL_MAX_LENGTH).pipe(z.email()))
    .min(1)
    .max(MAX_COUPON_ASSIGN_BATCH),
});

/** Type of the coupon assignment body. */
export type AssignCouponRequest = z.infer<typeof assignCouponRequestSchema>;

/** One use of a coupon, with who and which order. */
export const adminCouponRedemptionSchema = z.object({
  id: z.string(),
  customer: adminPersonSchema.nullable(),
  orderId: z.string(),
  status: z.enum(COUPON_REDEMPTION_STATUSES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Type of one coupon redemption for admins. */
export type AdminCouponRedemption = z.infer<typeof adminCouponRedemptionSchema>;

/** Query of the redemptions of one coupon: the cursor members. Newest first. */
export const adminCouponRedemptionListQuerySchema = z.object(cursorQueryShape);

/** Type of the coupon redemptions query, after defaults. */
export type AdminCouponRedemptionListQuery = z.infer<typeof adminCouponRedemptionListQuerySchema>;

/** Answer of the redemptions of one coupon, newest first. */
export const adminCouponRedemptionListResponseSchema = listPageSchema(adminCouponRedemptionSchema);

/** Type of the coupon redemptions answer. */
export type AdminCouponRedemptionListResponse = z.infer<
  typeof adminCouponRedemptionListResponseSchema
>;

/** A coupon with its holders. */
export const adminCouponDetailSchema = z.object({
  coupon: adminCouponSchema,
  /** Newest first, up to `COUPON_DETAIL_CUSTOMER_LIMIT` (`assignedCount` is the total). */
  customers: z.array(adminPersonSchema.extend({ assignedAt: z.iso.datetime() })),
});

/** Type of a coupon detail. */
export type AdminCouponDetail = z.infer<typeof adminCouponDetailSchema>;

/** How many holders a coupon detail lists at most. */
export const COUPON_DETAIL_CUSTOMER_LIMIT = 100;
