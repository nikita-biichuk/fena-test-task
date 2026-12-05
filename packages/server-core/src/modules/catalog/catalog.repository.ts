import { Injectable } from '@nestjs/common';
import { and, asc, eq, getTableColumns, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { AdminProductListQuery, ListPage } from '@fena-test-task/shared';
import {
  containsPattern,
  DatabaseService,
  keysetPage,
  type KeysetColumn,
} from '../../infrastructure/database';
import { productUpsertSet } from './catalog.mapper';
import { products, type ProductRow } from './catalog.schema';

/** The sort columns of the admin products list. `name` is compared case insensitively; products with no category sort as the largest value. */
const PRODUCT_SORT_COLUMNS: Record<AdminProductListQuery['sort'], KeysetColumn> = {
  name: { expression: sql`lower(${products.name})`, type: 'text' },
  inStock: { expression: products.inStock, type: 'integer' },
  category: { expression: products.category, type: 'text', nullable: true },
  updatedAt: { expression: products.updatedAt, type: 'timestamptz' },
};

/** Product queries. Only this module's service and seed touch the `products` table. */
@Injectable()
export class CatalogRepository {
  constructor(private readonly database: DatabaseService) {}

  listAll(): Promise<ProductRow[]> {
    return this.database.db.select().from(products).orderBy(asc(products.name));
  }

  async findById(id: string): Promise<ProductRow | undefined> {
    const [row] = await this.database.db.select().from(products).where(eq(products.id, id));
    return row;
  }

  async findByIds(ids: string[]): Promise<ProductRow[]> {
    if (ids.length === 0) return [];
    return this.database.db.select().from(products).where(inArray(products.id, ids));
  }

  /**
   * Locks the rows (`FOR UPDATE`) in ascending ID order and returns them in that order. Every
   * transaction that locks several products must do it this way, so two carts cannot deadlock.
   */
  async lockByIds(ids: string[]): Promise<ProductRow[]> {
    if (ids.length === 0) return [];
    return this.database.db
      .select()
      .from(products)
      .where(inArray(products.id, ids))
      .orderBy(asc(products.id))
      .for('update');
  }

  /**
   * Takes `quantity` units out of stock. Guarded, so stock cannot drop below zero unless selling
   * out of stock is allowed. Returns false when the guard refused.
   */
  async reserveStock(id: string, quantity: number): Promise<boolean> {
    const rows = await this.database.db
      .update(products)
      .set({ inStock: sql`${products.inStock} - ${quantity}`, updatedAt: sql`now()` })
      .where(
        and(
          eq(products.id, id),
          or(eq(products.allowSellingWhenOutOfStock, true), gte(products.inStock, quantity)),
        ),
      )
      .returning({ id: products.id });
    return rows.length > 0;
  }

  /** Puts `quantity` units back into stock, the exact reverse of `reserveStock`. */
  async releaseStock(id: string, quantity: number): Promise<void> {
    await this.database.db
      .update(products)
      .set({ inStock: sql`${products.inStock} + ${quantity}`, updatedAt: sql`now()` })
      .where(eq(products.id, id));
  }

  async upsertByName(values: typeof products.$inferInsert): Promise<ProductRow> {
    const [row] = await this.database.db
      .insert(products)
      .values(values)
      .onConflictDoUpdate({
        target: products.name,
        set: { ...productUpsertSet(values), updatedAt: new Date() },
      })
      .returning();
    return row as ProductRow;
  }

  /** One page of products for the admin page: search by name, category and stock filters, a sort. Keyset on (sort column, id). */
  listForAdmin(query: AdminProductListQuery): Promise<ListPage<ProductRow>> {
    const { cursor, limit, sort, dir, ...filters } = query;
    const where = and(
      query.search ? sql`${products.name} ilike ${containsPattern(query.search)}` : undefined,
      query.category === 'none'
        ? isNull(products.category)
        : query.category
          ? eq(products.category, query.category)
          : undefined,
      query.stock === 'out' ? lte(products.inStock, 0) : undefined,
    );
    return keysetPage({
      request: { scope: 'admin.products', sort, dir, filters, cursor, limit },
      sort: PRODUCT_SORT_COLUMNS[sort],
      id: { expression: products.id, type: 'uuid' },
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(products), ...keys })
          .from(products)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }

  /** Writes the edited fields of a product. Call it for a row locked by `lockByIds`. */
  async updateFields(
    id: string,
    patch: Partial<
      Pick<
        ProductRow,
        | 'name'
        | 'shortDescription'
        | 'category'
        | 'priceGbpMinor'
        | 'priceEurMinor'
        | 'inStock'
        | 'allowSellingWhenOutOfStock'
      >
    >,
  ): Promise<ProductRow | undefined> {
    const [row] = await this.database.db
      .update(products)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(products.id, id))
      .returning();
    return row;
  }
}
