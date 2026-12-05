import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { PRODUCT_CATEGORIES } from '@fena-test-task/shared';
import { inList } from '../../infrastructure/database';

/**
 * Existing products, as in the brief. The brief's `priceList` is two nullable columns: a
 * missing price means the product is not sold in that currency. Prices exclude VAT.
 */
export const products = pgTable(
  'products',
  {
    id: uuid('id')
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: text('name').notNull().unique(),
    shortDescription: text('short_description').notNull(),
    // Reserved stock is subtracted, so it can go negative when selling out of stock is allowed.
    inStock: integer('in_stock').notNull(),
    allowSellingWhenOutOfStock: boolean('allow_selling_when_out_of_stock').notNull().default(false),
    category: text('category'),
    priceGbpMinor: integer('price_gbp_minor'),
    priceEurMinor: integer('price_eur_minor'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [
    // The admin products list, one index per sort column, each ended by the ID (the keyset tie break).
    index('products_name_idx').on(sql`lower(${t.name})`, t.id),
    index('products_stock_idx').on(t.inStock, t.id),
    index('products_category_idx').on(t.category, t.id),
    index('products_updated_idx').on(t.updatedAt, t.id),
    check(
      'products_category_check',
      sql`${t.category} is null or ${inList(t.category, PRODUCT_CATEGORIES)}`,
    ),
    check(
      'products_prices_check',
      sql`(${t.priceGbpMinor} is null or ${t.priceGbpMinor} >= 0) and (${t.priceEurMinor} is null or ${t.priceEurMinor} >= 0)`,
    ),
  ],
);

/** A stored product row. */
export type ProductRow = typeof products.$inferSelect;
