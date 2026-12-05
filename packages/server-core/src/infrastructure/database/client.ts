import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

const POOL_CONNECTION_TIMEOUT_MS = 5000;

const POOL_STATEMENT_TIMEOUT_MS = 30_000;

/** Ends a transaction a lost caller left idle, so it cannot hold locks. */
const POOL_IDLE_IN_TRANSACTION_TIMEOUT_MS = 60_000;

/**
 * Timeouts make a hung Postgres fail requests and jobs instead of queueing them. The ISO
 * `DateStyle` is needed because list cursors carry timestamps as text. The caller must `end()` the
 * pool.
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

export function createDatabase(pool: Pool): NodePgDatabase {
  return drizzle(pool);
}

export async function runMigrations(db: NodePgDatabase, migrationsFolder: string): Promise<void> {
  await migrate(db, { migrationsFolder });
}
