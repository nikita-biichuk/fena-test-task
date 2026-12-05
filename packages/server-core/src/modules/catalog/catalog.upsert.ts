import { sql } from 'drizzle-orm';
import type { Database } from '../../infrastructure/database';
import { productUpsertSet } from './catalog.mapper';
import { products, type ProductRow } from './catalog.schema';

// ON CONFLICT cannot name the `lower(name)` index (drizzle takes columns only), so a conflict on
// either unique index inserts nothing and the row with the same name in any case is updated.
export async function upsertProductByName(
  db: Database,
  values: typeof products.$inferInsert,
): Promise<ProductRow> {
  const [inserted] = await db.insert(products).values(values).onConflictDoNothing().returning();
  if (inserted) return inserted;
  const [updated] = await db
    .update(products)
    .set({ ...productUpsertSet(values), updatedAt: new Date() })
    .where(sql`lower(${products.name}) = lower(${values.name})`)
    .returning();
  return updated as ProductRow;
}
