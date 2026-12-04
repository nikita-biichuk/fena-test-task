import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

/** Creates a connection pool. The caller owns it and must call `end()`. */
export function createPool(connectionString: string, max = 10): Pool {
  return new Pool({ connectionString, max });
}

/** Wraps a pool in a Drizzle client. */
export function createDatabase(pool: Pool): NodePgDatabase {
  return drizzle(pool);
}

/** Applies every pending SQL migration from the folder. Only `pnpm db:migrate` calls this. */
export async function runMigrations(db: NodePgDatabase, migrationsFolder: string): Promise<void> {
  await migrate(db, { migrationsFolder });
}
