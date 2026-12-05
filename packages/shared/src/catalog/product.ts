import { z } from 'zod';

/** Product categories. A product with no category has `null`. */
export const PRODUCT_CATEGORIES = ['furniture', 'electronics'] as const;

/** One product category. */
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

/** Prices in minor units, excluding VAT. A missing price means not sold in that currency. */
export const priceListSchema = z.object({
  gbpMinor: z.number().int().min(0).optional(),
  eurMinor: z.number().int().min(0).optional(),
});

/** A product, as in the brief. */
export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  inStock: z.number().int(),
  allowSellingWhenOutOfStock: z.boolean(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  priceList: priceListSchema,
});

/** Type of a price list. */
export type PriceList = z.infer<typeof priceListSchema>;

/** Type of a product. */
export type Product = z.infer<typeof productSchema>;
