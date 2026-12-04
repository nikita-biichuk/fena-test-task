import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';

/** A Drizzle database handle: the pool itself or a transaction, queried the same way. */
export type Database = PgDatabase<NodePgQueryResultHKT>;
