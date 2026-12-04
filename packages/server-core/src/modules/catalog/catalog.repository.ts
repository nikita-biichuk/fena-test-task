import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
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
