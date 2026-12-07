# Maintenance module

`modules/maintenance/`. Worker only (`MaintenanceJobsModule`, loaded by `roots/worker.module.ts`). Owns no tables and never touches one: it calls each owner's purge.

## The hourly run (`maintenance.service.ts`, queue `maintenance-sweeper`, scheduler ID `maintenance-sweeper`)

| Owner call | Removes |
| --- | --- |
| `AuthMaintenanceService.purgeSessions` | Sessions 7 days after they expired or were revoked |
| `AuthMaintenanceService.purgeLoginTokens` | Login tokens 1 day after use or expiry |
| `OutboxMaintenanceService.purgeSent` | `sent` emails after 90 days (failed and unsent stay) |
| `IdempotencyService.purgeExpired` | Idempotency keys past their 24 hour expiry |
| `TicketAnonymisationService.anonymiseClosed` | Anonymises (never deletes) tickets 90 days after `closed_at` |

Retention periods are named constants in `domain/retention.ts` (`CLOSED_TICKET_RETENTION_DAYS` and the rest), batch of 500 rows, at most 100 batches per table per run; cutoffs use the database clock (`olderThanDays`).

## How a purge works

`purgeInBatches` over `deleteBatchWhere` (`infrastructure/database/purge.ts`): `DELETE ... WHERE id IN (SELECT id ... LIMIT n FOR UPDATE SKIP LOCKED)`. Two runs at once take different rows; a backlog bigger than one run is finished by the next hour. A failing purge is logged, the others still run, then the job fails (and retries).

## Adding a retention rule

1. A named constant in `domain/retention.ts`.
2. A purge or anonymise method on the owning module's service (the owner knows its table and its rules).
3. Call it from `MaintenanceService.run`.
4. An index that serves the cutoff condition.
5. A case in `test/integration/maintenance-sweeper.int.test.ts`.
