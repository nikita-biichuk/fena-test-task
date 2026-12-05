import type { ProductCategory } from '@fena-test-task/shared';
import type { products } from './catalog.schema';

/** Prices are minor units excluding VAT. */
export interface ProductInput {
  name: string;
  shortDescription: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: ProductCategory | null;
  icon?: string | null;
  priceList: { gbpMinor?: number; eurMinor?: number };
}

// Everything but the name and the stock, which orders change
// at runtime, so an existing product keeps its own stock.
export function productUpsertSet(values: typeof products.$inferInsert) {
  return {
    shortDescription: values.shortDescription,
    allowSellingWhenOutOfStock: values.allowSellingWhenOutOfStock,
    category: values.category,
    icon: values.icon,
    priceGbpMinor: values.priceGbpMinor,
    priceEurMinor: values.priceEurMinor,
  };
}

export function toRow(input: ProductInput): typeof products.$inferInsert {
  return {
    name: input.name,
    shortDescription: input.shortDescription,
    inStock: input.inStock,
    allowSellingWhenOutOfStock: input.allowSellingWhenOutOfStock,
    category: input.category,
    icon: input.icon ?? null,
    priceGbpMinor: input.priceList.gbpMinor ?? null,
    priceEurMinor: input.priceList.eurMinor ?? null,
  };
}
