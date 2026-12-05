import type { ProductIconKey } from '@fena-test-task/shared';
import type { Database } from '../../infrastructure/database';
import { toRow, type ProductInput } from './catalog.mapper';
import { upsertProductByName } from './catalog.upsert';

// A seed icon must be on the curated list, which a plain `string` would not check.
type SeedProduct = ProductInput & { icon: ProductIconKey | null };

// Covers every business rule: GBP only, EUR only, out of stock with and without selling allowed,
// stock of 1, no category, furniture and electronics.
const SEED_PRODUCTS: SeedProduct[] = [
  {
    name: 'Oak Coffee Table',
    shortDescription: 'Solid oak coffee table with a natural oil finish.',
    inStock: 25,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    icon: 'armchair',
    priceList: { gbpMinor: 12900, eurMinor: 14900 },
  },
  {
    name: 'Chesterfield Sofa (UK range)',
    shortDescription: 'Three seater leather sofa, sold in the UK only.',
    inStock: 8,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    icon: 'sofa',
    priceList: { gbpMinor: 89900 },
  },
  {
    name: 'Dublin Writing Desk',
    shortDescription: 'Walnut writing desk with two drawers, sold in the euro zone only.',
    inStock: 5,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    icon: 'lamp-desk',
    priceList: { eurMinor: 34900 },
  },
  {
    name: 'Wireless Headphones',
    shortDescription: 'Over ear headphones with noise cancelling and 30 hours of battery.',
    inStock: 40,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    icon: 'headphones',
    priceList: { gbpMinor: 8999, eurMinor: 9999 },
  },
  {
    name: 'Limited Edition Monitor',
    shortDescription: '27 inch studio monitor. Sold out, not available to order.',
    inStock: 0,
    allowSellingWhenOutOfStock: false,
    category: 'electronics',
    icon: 'monitor',
    priceList: { gbpMinor: 24999, eurMinor: 27999 },
  },
  {
    name: 'Pre-order Gaming Laptop',
    shortDescription: 'Out of stock for now, but you can order it and we ship when it lands.',
    inStock: 0,
    allowSellingWhenOutOfStock: true,
    category: 'electronics',
    icon: 'laptop',
    priceList: { gbpMinor: 149900, eurMinor: 169900 },
  },
  {
    name: 'Last One Floor Lamp',
    shortDescription: 'Brass floor lamp. Only one left.',
    inStock: 1,
    allowSellingWhenOutOfStock: false,
    category: 'furniture',
    icon: 'lamp',
    priceList: { gbpMinor: 5900, eurMinor: 6900 },
  },
  {
    name: 'Reusable Shopping Bag',
    shortDescription: 'Sturdy cotton bag. No category.',
    inStock: 100,
    allowSellingWhenOutOfStock: false,
    category: null,
    icon: 'shopping-bag',
    priceList: { gbpMinor: 499, eurMinor: 549 },
  },
];

// An existing product keeps its current stock, so
// re-seeding never undoes stock that orders reserved.
export async function seedProducts(db: Database): Promise<void> {
  for (const product of SEED_PRODUCTS) {
    await upsertProductByName(db, toRow(product));
  }
}
