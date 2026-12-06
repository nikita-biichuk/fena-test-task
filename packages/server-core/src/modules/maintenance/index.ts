/** Worker only submodule: the hourly sweeper that deletes old sessions, tokens, sent emails and idempotency keys. */
export { MaintenanceJobsModule } from './jobs/maintenance-jobs.module';

/** Runs every purge once, for the sweeper and tests. */
export { MaintenanceService } from './maintenance.service';

/** How many rows each purge deleted in one run. */
export type { MaintenanceCounts } from './maintenance.service';

/** Days a session is kept after it expires or is revoked. */
export { SESSION_RETENTION_DAYS } from './domain/retention';

/** Days a login token is kept after it is used or expires. */
export { LOGIN_TOKEN_RETENTION_DAYS } from './domain/retention';

/** Days a sent email is kept. */
export { SENT_EMAIL_RETENTION_DAYS } from './domain/retention';

/** Milliseconds between two runs of the maintenance sweeper. */
export { MAINTENANCE_SWEEPER_INTERVAL_MS } from './domain/retention';

/** Rows one purge statement deletes at most. */
export { PURGE_BATCH_SIZE } from './domain/retention';

/** Statements one purge runs at most. */
export { PURGE_MAX_BATCHES } from './domain/retention';
