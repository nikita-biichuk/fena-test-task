import type { Database } from '../database';
import { products } from './catalog.schema';
import { toRow, type ProductInput } from './catalog.service';

// Written by hand to match the brief's product structure and to cover every business rule:
// GBP only, EUR only, out of stock with and without selling allowed, stock of 1, no category,
// furniture and electronics.
const SEED_PRODUCTS: ProductInput[] = [
  {
    name: 'Oak Coffee Table',
    shortDescription: 'Solid oak coffee table with a natural oil finish.',
    inStock: 25,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { gbpMinor: 12900, eurMinor: 14900 },
  },
  {
    name: 'Chesterfield Sofa (UK range)',
    shortDescription: 'Three seater leather sofa, sold in the UK only.',
    inStock: 8,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { gbpMinor: 89900 },
  },
  {
    name: 'Dublin Writing Desk',
    shortDescription: 'Walnut writing desk with two drawers, sold in the euro zone only.',
    inStock: 5,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { eurMinor: 34900 },
  },
  {
    name: 'Wireless Headphones',
    shortDescription: 'Over ear headphones with noise cancelling and 30 hours of battery.',
    inStock: 40,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    priceList: { gbpMinor: 8999, eurMinor: 9999 },
  },
  {
    name: 'Limited Edition Monitor',
    shortDescription: '27 inch studio monitor. Sold out, not available to order.',
    inStock: 0,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    priceList: { gbpMinor: 24999, eurMinor: 27999 },
  },
  {
    name: 'Pre-order Gaming Laptop',
    shortDescription: 'Out of stock for now, but you can order it and we ship when it lands.',
    inStock: 0,
    allowSellingWhenOutOfStock: true,
    category: 'electronics',
    priceList: { gbpMinor: 149900, eurMinor: 169900 },
  },
  {
    name: 'Last One Floor Lamp',
    shortDescription: 'Brass floor lamp. Only one left.',
    inStock: 1,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    priceList: { gbpMinor: 5900, eurMinor: 6900 },
  },
  {
    name: 'Reusable Shopping Bag',
    shortDescription: 'Sturdy cotton bag. No category.',
    inStock: 100,
    allowSellingWhenOutOfStock: false,
    category: null,
    priceList: { gbpMinor: 499, eurMinor: 549 },
  },
];

/**
 * Upserts the seed products by name. An existing product keeps its current stock, so
 * re-seeding never undoes stock that orders have reserved.
 */
export async function seedProducts(db: Database): Promise<void> {
  for (const product of SEED_PRODUCTS) {
    const values = toRow(product);
    await db
      .insert(products)
      .values(values)
      .onConflictDoUpdate({
        target: products.name,
        set: {
          shortDescription: values.shortDescription,
          allowSellingWhenOutOfStock: values.allowSellingWhenOutOfStock,
          category: values.category,
          priceGbpMinor: values.priceGbpMinor,
          priceEurMinor: values.priceEurMinor,
        },
      });
  }
}
