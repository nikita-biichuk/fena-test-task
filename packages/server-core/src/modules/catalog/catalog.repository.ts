import { Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../database';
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
}
