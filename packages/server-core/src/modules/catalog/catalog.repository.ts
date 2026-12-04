import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { AdminProductListQuery } from '@fena-test-task/shared';
import { containsPattern, DatabaseService } from '../database';
import { products, type ProductRow } from './catalog.schema';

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
        // Stock is runtime state (orders reserve it), so an existing product keeps its own.
        set: {
          shortDescription: values.shortDescription,
          allowSellingWhenOutOfStock: values.allowSellingWhenOutOfStock,
          category: values.category,
          priceGbpMinor: values.priceGbpMinor,
          priceEurMinor: values.priceEurMinor,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row as ProductRow;
  }

  /** One page of products for the admin page: search by name, category and stock filters, a sort. Ties break on the ID. */
  async listForAdmin(query: AdminProductListQuery): Promise<{ rows: ProductRow[]; total: number }> {
    const where = and(
      query.search ? sql`${products.name} ilike ${containsPattern(query.search)}` : undefined,
      query.category === 'none'
        ? isNull(products.category)
        : query.category
          ? eq(products.category, query.category)
          : undefined,
      query.stock === 'out' ? lte(products.inStock, 0) : undefined,
    );
    const direction = query.dir === 'asc' ? asc : desc;
    const column: Record<AdminProductListQuery['sort'], SQL | PgColumn> = {
      name: sql`lower(${products.name})`,
      inStock: products.inStock,
      // Products without a category always come last.
      category: sql`${products.category} ${sql.raw(query.dir)} nulls last`,
      updatedAt: products.updatedAt,
    };
    const order = query.sort === 'category' ? column.category : direction(column[query.sort]);
    const rows = await this.database.db
      .select()
      .from(products)
      .where(where)
      .orderBy(order, direction(products.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);
    const [totals] = await this.database.db.select({ total: count() }).from(products).where(where);
    return { rows, total: totals?.total ?? 0 };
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
