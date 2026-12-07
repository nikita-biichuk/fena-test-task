# apps/api

## Overview

The HTTP process: bootstraps NestJS with `ApiModule` from `@fena-test-task/server-core`. Stateless and meant to run as several instances. Holds bootstrap code only; every controller and service lives in `packages/server-core`. Needs Postgres and Redis (see root `AGENTS.md` for `pnpm infra:up`); its env is `apps/api/.env.example` (copy to `.env` beside it with `pnpm setup:env`); an invalid or missing env var makes it exit with code 1 and a message naming the variable, and so does a database that lacks a migration of `packages/server-core/drizzle` (the message names them; the build copies that folder into `dist`). `GET /api/health/ready` also reports `migrations`, and `GET /api/health/worker` says whether a worker heartbeat is fresh (see `packages/server-core/AGENTS.md`).

## Commands

```bash
pnpm --filter @fena-test-task/api dev      # port 8888, restarts on server-core edits, loads apps/api/.env
pnpm --filter @fena-test-task/api build    # SWC into dist/
pnpm --filter @fena-test-task/api start    # plain node on the build output, loads apps/api/.env
pnpm --filter @fena-test-task/api test
```

## Conventions

- Imports only `@fena-test-task/server-core` and `@fena-test-task/shared` public entries, never `apps/worker` (lint enforced).
- Never reads `process.env` (lint enforced): the port comes from `ApiConfig`. It validates only the api variables (`NODE_ENV`, `PORT`, `LOG_LEVEL`, `WEB_ORIGIN`, `TRUST_PROXY`, `DATABASE_URL`, `REDIS_URL`, `AUTH_LOG_MAGIC_LINKS`); it reads no SMTP or queue variable. `createApp` applies `configureApi` (the `/api` prefix, Helmet, CORS, body limit, pino), the same setup the integration tests use.
- HTTP tests go through Supertest against the real Nest app. Its tests need Docker (Testcontainers), and `startup.test.ts` builds the app and runs it as a separate process.
- `src/startup.test.ts` and `src/vitest.d.ts` are the same in `apps/api` and `apps/worker` on purpose: the lint boundary lets an app import only the server-core public entry, so test helpers cannot be shared between them.

## Gotchas

- Runtime dependencies of `server-core` must be declared here too (see `packages/server-core/AGENTS.md`).

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
