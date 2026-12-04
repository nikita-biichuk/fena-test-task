// Public surface of the database module: the connection, the transaction helper and client helpers.
/** Global module that provides `DatabaseService` and `TransactionRunner`. */
export { DatabaseModule } from './database.module';
/** The database connection; repositories query through its `db`. */
export { DatabaseService } from './database.service';
/** Runs a function in one transaction that spans several modules. */
export { TransactionRunner } from './transaction-runner';
/** A Drizzle handle, either the pool or a transaction. */
export type { Database } from './database.types';
/** Creates a Postgres connection pool for scripts and tests. */
export { createPool } from './client';
/** Wraps a pool in a Drizzle client for scripts and tests. */
export { createDatabase } from './client';
/** Applies pending SQL migrations from a folder. */
export { runMigrations } from './client';
/** Builds a `column IN (...)` SQL fragment for CHECK constraints. */
export { inList } from './sql';
