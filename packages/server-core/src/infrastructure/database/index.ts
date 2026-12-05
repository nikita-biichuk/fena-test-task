// Public surface of the database module: the connection, the transaction helper and client helpers.
/** Global module that provides `DatabaseService` and `TransactionRunner`. */
export { DatabaseModule } from './database.module';
/** The database connection; repositories query through its `db`. */
export { DatabaseService } from './database.service';
/** Runs a function in one transaction that spans several modules. */
export { TransactionRunner } from './transaction/transaction-runner';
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
/** Conditions that keep a timestamp between two calendar days (UTC), both inclusive. */
export { dayRange } from './sql';
/** A condition that keeps a timestamp within the last N days of the database clock, or none for all time. */
export { withinLastDays } from './sql';
/** An ILIKE pattern that matches text anywhere, with its wildcards escaped. */
export { containsPattern } from './sql';
/** An ILIKE pattern that matches text starting with a prefix, with its wildcards escaped. */
export { startsWithPattern } from './sql';
/** True when a query error is a Postgres unique violation. */
export { isUniqueViolation } from './sql';
/** Keyset (cursor) paging of one list: `{ items, nextCursor, prevCursor }`, never `OFFSET`. */
export { keysetPage } from './paging/keyset';
/** A column a list is ordered by, with its SQL type and whether it may be NULL. */
export type { KeysetColumn } from './paging/keyset';
/** The key columns a keyset query selects, so the next cursors can be built. */
export type { KeysetKeys } from './paging/keyset';
/** What a repository runs for a keyset page: the key columns, the condition, the order and the limit. */
export type { KeysetQuery } from './paging/keyset';
/** What one list request needs to page by keyset: list, sort, direction, filters, cursor and limit. */
export type { KeysetRequest } from './paging/keyset';
