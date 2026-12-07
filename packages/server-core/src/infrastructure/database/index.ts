/** Global module that provides `DatabaseService` and `TransactionRunner`. */
export { DatabaseModule } from './database.module';
/** The database connection; repositories query through its `db`. */
export { DatabaseService } from './database.service';
/** Checks that every migration the code ships is applied, at boot and for readiness. */
export { MigrationStatusService } from './migration-status.service';
/** The migrations of the drizzle journal that ship with the code, in order. */
export { readJournal } from './migration-journal';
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
/** Condition keeping a timestamp within the last N days of the database clock, or none. */
export { withinLastDays } from './sql';
/** An ILIKE pattern that matches text anywhere, with its wildcards escaped. */
export { containsPattern } from './sql';
/** An ILIKE pattern that matches text starting with a prefix, with its wildcards escaped. */
export { startsWithPattern } from './sql';
/** Condition for a timestamp more than N days before the database clock. */
export { olderThanDays } from './sql';
/** True when a query error is a Postgres unique violation. */
export { isUniqueViolation } from './sql';
/** Keyset (cursor) paging of one list: `{ items, nextCursor, prevCursor }`, never `OFFSET`. */
export { keysetPage } from './paging/keyset';
/** A column a list is ordered by, with its SQL type and whether it may be NULL. */
export type { KeysetColumn } from './paging/keyset';
/** What one list request needs for keyset paging: list, sort, direction, filters, cursor, limit. */
export type { KeysetRequest } from './paging/keyset';
/** How much one purge may delete: rows per statement and statements per run. */
export type { PurgeLimits } from './purge';
/** What an age based purge needs: the age in days and the batch limits. */
export type { AgedPurgeOptions } from './purge';
/** Runs a batch delete until a batch comes back short or the run's cap is reached. */
export { purgeInBatches } from './purge';
/** Deletes up to a limit of matching rows by ID, skipping rows another run holds. */
export { deleteBatchWhere } from './purge';
