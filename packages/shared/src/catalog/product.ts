import { z } from 'zod';
import { priceListSchema } from '../common/market';
import { storedProductIconSchema } from './product-icon';

/** Product categories. A product with no category has `null`. */
export const PRODUCT_CATEGORIES = ['furniture', 'electronics'] as const;

/** One product category. */
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

/** A product with its price list and stock. */
export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  inStock: z.number().int(),
  allowSellingWhenOutOfStock: z.boolean(),
  category: z.enum(PRODUCT_CATEGORIES).nullable(),
  icon: storedProductIconSchema,
  priceList: priceListSchema,
});

/** Type of a product. */
export type Product = z.infer<typeof productSchema>;
