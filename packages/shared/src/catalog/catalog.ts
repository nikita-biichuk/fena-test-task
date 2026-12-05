import { z } from 'zod';
import { COUNTRIES, CURRENCIES } from '../common/market';
import { PRODUCT_CATEGORIES } from './product';
import { storedProductIconSchema } from './product-icon';

/** How a product's stock reads on the shop: plenty, a few left, none, or none but orderable. */
export const STOCK_STATUSES = ['in_stock', 'low_stock', 'out_of_stock', 'backorder'] as const;

/** One stock status. */
export type StockStatus = (typeof STOCK_STATUSES)[number];

/** Why a product cannot be added to the cart. */
export const UNAVAILABLE_REASONS = ['no_price', 'out_of_stock'] as const;

/** One reason a product is unavailable. */
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

/** A product as the shop lists it, with the unit price including VAT in the shopper's currency. */
export const productListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  icon: storedProductIconSchema,
  stockStatus: z.enum(STOCK_STATUSES),
  /** Units left, never below zero. */
  inStock: z.number().int().min(0),
  /** True when the product can be ordered beyond its stock, so stock does not cap the cart. */
  allowSellingWhenOutOfStock: z.boolean(),
  /** Unit price with VAT in minor units, rounded half up; `null` when not sold in this currency. */
  unitPriceMinor: z.number().int().min(0).nullable(),
  available: z.boolean(),
  unavailableReason: z.enum(UNAVAILABLE_REASONS).nullable(),
});

/** Type of a product in the shop list. */
export type ProductListItem = z.infer<typeof productListItemSchema>;

/** Query of the product list: the country a guest picked, GB by default. */
export const productListQuerySchema = z.object({
  country: z.enum(COUNTRIES).default('GB'),
});

/** The shop's product list with the context its prices were worked out in. */
export const productListResponseSchema = z.object({
  country: z.enum(COUNTRIES),
  currency: z.enum(CURRENCIES),
  /** VAT rate in percent that is included in every price. */
  vatRatePercent: z.number().min(0).max(100),
  maxQuantityPerLine: z.number().int().min(1),
  products: z.array(productListItemSchema),
});

/** Type of the product list answer. */
export type ProductListResponse = z.infer<typeof productListResponseSchema>;
