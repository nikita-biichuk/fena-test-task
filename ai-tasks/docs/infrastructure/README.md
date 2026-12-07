# Infrastructure

`packages/server-core/src/infrastructure/<name>/`: technical plumbing with no business rules. Never imports `modules/`. Each folder's `index.ts` is its only import surface.

| Folder | Provides | Details |
| --- | --- | --- |
| `config` | Env validated once by zod per process: `apiEnvSchema` (`ApiConfig`), `workerEnvSchema` (`WorkerConfig`), `cliEnvSchema` (`CliConfig`); `AppConfig` is what api and worker share | Below |
| `database` | Pool, `DatabaseService.db`, `TransactionRunner`, keyset paging, purge helper, SQL helpers, migration check | [database.md](database.md) |
| `redis` | Connections, command timeouts (`with-timeout.ts`) | |
| `queue` | `QueuesService`, `@QueueProcessor`, `WorkerRunner`, heartbeat | [../architecture/background-jobs.md](../architecture/background-jobs.md) |
| `idempotency` | `IdempotencyService.execute`, `idempotency_keys` table | [../architecture/concurrency.md](../architecture/concurrency.md) |
| `security` | `OriginGuard`, `RateLimiter`, general rate limit, Redis throttler storage | [security.md](security.md) |
| `errors` | `DomainError` subclasses, the problem+json filter, `requireUuid` | Below |
| `logging` | pino options, request context, secret scrubbing | Below |
| `health` | `/api/health/live`, `/ready`, `/worker` | Below |

## Config

- Each process loads only its own `.env` (`apps/api/.env`, `apps/worker/.env`, `packages/server-core/.env` for CLI scripts) and validates only the variables it reads. There is no root `.env`.
- `ConfigModule.forApi()` / `forWorker()` validate at boot and provide `AppConfig` plus `ApiConfig` or `WorkerConfig`. Inject `ApiConfig` only in code the API loads, `WorkerConfig` only in worker code.
- No `process.env` anywhere else in backend code (lint enforced), except tests.
- Agents never read or edit a `.env`; change `.env.example`.

## Errors

- Throw a `DomainError` subclass (typed, with a `code` and HTTP status). One filter (`problem-details.filter.ts`) turns it into `application/problem+json`.
- Codes are stable strings the web app switches on (`ORDER_EXPIRED`, `INVALID_CURSOR`, `REQUEST_IN_PROGRESS`, `ACCOUNT_SUSPENDED`, ...). Add a new code rather than reusing one with a different meaning.
- `DependencyUnavailableError` is 503 (health checks).

## Logging

- pino through the Nest `Logger`. The request ID is attached automatically to every line, audit row and job.
- Never log emails, tokens or cookies; `scrub.ts` redacts known secret fields. `AUTH_LOG_MAGIC_LINKS=true` logs login links locally and is refused when `NODE_ENV=production`.
- One logger per process: a test that checks log output runs one app per file.

## Health

| Route | Checks | Use |
| --- | --- | --- |
| `GET /api/health/live` | Nothing | Liveness: restart the process if it fails |
| `GET /api/health/ready` | Postgres, Redis, migrations applied | Readiness: route traffic only when 200 |
| `GET /api/health/worker` | A worker heartbeat in the last 30 s | Monitoring only; not part of `ready` (restarting an API never fixes a worker) |

Health routes skip every rate limit.

## Migration check

`MigrationStatusService` compares `drizzle/meta/_journal.json` (copied beside the compiled code) with `drizzle.__drizzle_migrations` at boot. The API and the worker refuse to start while a migration is missing. Apps never migrate on startup; `pnpm db:migrate` does.
