import { inArray, type SQL } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { Database } from './database.types';

/** How much one purge may delete: rows per statement and statements per run. */
export interface PurgeLimits {
  batchSize: number;
  maxBatches: number;
}

/** A purge of rows older than a number of days, within the same limits. */
export interface AgedPurgeOptions extends PurgeLimits {
  olderThanDays: number;
}

/**
 * Runs `deleteBatch` until a batch comes back short or `maxBatches` is reached, and returns the
 * total. Each batch is its own statement, so locks and transactions stay small, and a backlog
 * that is bigger than one run is finished by the next run.
 */
export async function purgeInBatches(
  deleteBatch: (batchSize: number) => Promise<number>,
  limits: PurgeLimits,
): Promise<number> {
  let total = 0;
  for (let batch = 0; batch < limits.maxBatches; batch += 1) {
    const deleted = await deleteBatch(limits.batchSize);
    total += deleted;
    if (deleted < limits.batchSize) break;
  }
  return total;
}

/**
 * Deletes up to `limit` rows matching `where`. `SKIP LOCKED` makes two runs at once take
 * different rows instead of waiting for each other, and a row another transaction holds is left
 * for the next run. `where` is required because Drizzle drops an undefined condition, which
 * would turn the purge into a delete of the whole table.
 */
export async function deleteBatchWhere(
  db: Database,
  table: PgTable & { id: AnyPgColumn },
  where: SQL,
  limit: number,
): Promise<number> {
  const batch = db
    .select({ id: table.id })
    .from(table)
    .where(where)
    .limit(limit)
    .for('update', { skipLocked: true });
  const rows = await db.delete(table).where(inArray(table.id, batch)).returning({ id: table.id });
  return rows.length;
}
