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
  priceList: { gbpMinor?: number | null; eurMinor?: number | null };
}

// Everything but the name (an admin may have changed its letter case) and the stock (orders change
// it), so an existing product keeps both.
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
