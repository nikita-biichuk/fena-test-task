import type { ProductCategory } from '@fena-test-task/shared';
import type { products } from './catalog.schema';

/** Input to create or update a product by name. Prices are minor units excluding VAT. */
export interface ProductInput {
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: ProductCategory | null;
  priceList: { gbpMinor?: number; eurMinor?: number };
}

/**
 * The columns an upsert by name refreshes: everything but the name and the stock, which is runtime
 * state (orders reserve it), so an existing product keeps its own. The seed and the repository use it.
 */
export function productUpsertSet(values: typeof products.$inferInsert) {
  return {
    shortDescription: values.shortDescription,
    allowSellingWhenOutOfStock: values.allowSellingWhenOutOfStock,
    category: values.category,
    priceGbpMinor: values.priceGbpMinor,
    priceEurMinor: values.priceEurMinor,
  };
}

/** Maps the brief's product shape to table columns. */
export function toRow(input: ProductInput): typeof products.$inferInsert {
  return {
    name: input.name,
    shortDescription: input.shortDescription,
    inStock: input.inStock,
    allowSellingWhenOutOfStock: input.allowSellingWhenOutOfStock,
    category: input.category,
    priceGbpMinor: input.priceList.gbpMinor ?? null,
    priceEurMinor: input.priceList.eurMinor ?? null,
  };
}
