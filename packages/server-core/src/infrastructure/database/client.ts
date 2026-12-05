import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

/** Longest a caller waits for a free connection before the query fails. */
export const POOL_CONNECTION_TIMEOUT_MS = 5000;

/** Longest one statement may run before Postgres cancels it. */
export const POOL_STATEMENT_TIMEOUT_MS = 30_000;

/** Longest a transaction may sit idle before Postgres ends it, so a lost caller cannot hold locks. */
export const POOL_IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;

/**
 * Creates a connection pool with timeouts, so a hung Postgres fails requests and jobs instead of
 * queueing them forever. Every connection uses the ISO `DateStyle`, because the cursors of the
 * lists carry timestamps as text (`value::text`) and read them back in that format. The caller
 * owns the pool and must call `end()`.
 */
export function createPool(connectionString: string, max = 10): Pool {
  return new Pool({
    connectionString,
    max,
    connectionTimeoutMillis: POOL_CONNECTION_TIMEOUT_MS,
    statement_timeout: POOL_STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout: POOL_IDLE_IN_TRANSACTION_TIMEOUT_MS,
    options: '-c DateStyle=ISO,MDY',
  });
}

/** Wraps a pool in a Drizzle client. */
export function createDatabase(pool: Pool): NodePgDatabase {
  return drizzle(pool);
}

/** Applies every pending SQL migration from the folder. Only `pnpm db:migrate` calls this. */
export async function runMigrations(db: NodePgDatabase, migrationsFolder: string): Promise<void> {
  await migrate(db, { migrationsFolder });
}
