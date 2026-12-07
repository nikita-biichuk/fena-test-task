# apps/worker

## Overview

The background process: a Nest application context (no HTTP) that loads `WorkerModule` from `@fena-test-task/server-core`. Runs queue consumers and scheduled jobs. Holds bootstrap code only. Its env is `apps/worker/.env.example` (copy to `.env` beside it with `pnpm setup:env`); it needs no `PORT` and no `WEB_ORIGIN`.

## Commands

```bash
pnpm --filter @fena-test-task/worker dev     # loads apps/worker/.env
pnpm --filter @fena-test-task/worker build
pnpm --filter @fena-test-task/worker start   # loads apps/worker/.env
pnpm --filter @fena-test-task/worker test
```

## Conventions

- Queues (`QUEUE_NAMES` and `CONSUMER_QUEUES` in shared): `email`, `outbox-relay`, `order-expiry`, `expiry-sweeper`, `refunds`, `refund-sweeper`, `maintenance-sweeper` (`email-dlq` is only read in the admin). The sweepers are repeat jobs with a fixed scheduler ID: `expiry-sweeper` every 60 s (expires orders only), `refund-sweeper`, `outbox-relay` every few seconds, and `maintenance-sweeper` every hour, which purges in small batches sessions expired or revoked over 7 days ago, login tokens used or expired over 1 day ago, outbox rows `sent` over 90 days ago (never `failed` or unsent ones) and expired idempotency keys. Bull Board lists every queue.
- A deployment that lists `WORKER_QUEUES` explicitly must include `maintenance-sweeper` to keep purging old sessions, login tokens, sent emails and idempotency keys: the key purge moved there from `expiry-sweeper`, so a list without it lets expired keys pile up. `all` already includes it.
- Never opens an HTTP port. It writes a heartbeat key to Redis every 10 s instead (expires after 30 s), which the api reads at `GET /api/health/worker`; like the api it refuses to start while a migration is missing.
- Imports only `@fena-test-task/server-core` and `@fena-test-task/shared` public entries, never `apps/api` (lint enforced).
- Queues can be split across deployments with `WORKER_QUEUES` (`all`, or a list such as `email`; see `CONSUMER_QUEUES` in shared). Never reads `process.env`: config comes from `WorkerConfig`, validated against the worker schema only (`NODE_ENV`, `LOG_LEVEL`, `WORKER_QUEUES`, `DATABASE_URL`, `REDIS_URL`, `SMTP_*`).
- `src/startup.test.ts` and `src/vitest.d.ts` are the same in `apps/api` and `apps/worker` on purpose: the lint boundary lets an app import only the server-core public entry, so test helpers cannot be shared between them.

## Gotchas

- Runtime dependencies of `server-core` must be declared here too (see `packages/server-core/AGENTS.md`).
- Its BullMQ workers keep the process alive. Tests need Docker (Testcontainers).

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
