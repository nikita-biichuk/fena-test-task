# 0002. Backend infrastructure

**Date**: 2026-12-04
**Status**: Accepted

## Summary

This gives the backend everything later specs lean on: Postgres, Redis and Mailpit in docker compose, validated config, JSON logs with request IDs, one error format, health checks, the audit log, runtime settings, and the full email pipeline (outbox, queue, retries, dead letter queue, admin editable templates). It also seeds the existing customers and products from the brief. No customer facing feature ships here, but every later spec plugs into it.

## Outcome

With Docker running, you can start the stack, migrate and seed the database, and run api and worker against it. Any backend code can write an audit row, read a setting, or send an email by writing one outbox row in its own transaction, and the email arrives in Mailpit even if the worker restarts or SMTP fails for a while. Every failure the API returns has the same shape, and integration tests run against real Postgres and Redis.

## Acceptance criteria

- **AC-1**: `docker compose up -d` starts Postgres, Redis (append only file on, `noeviction`) and Mailpit. On an empty database `pnpm db:migrate` then `pnpm db:seed` succeed, and running `pnpm db:seed` a second time leaves every table's row count unchanged. Seeding never overwrites a setting or template an admin has edited (those are inserted only when missing). `pnpm db:reset` returns everything to the seeded defaults. (`test`)
- **AC-2**: api or worker started with a missing or invalid env var exits with a non zero code and a message naming the variable. (`test`)
- **AC-3**: every API response carries an `x-request-id` header (the incoming one if it is a valid ID, else a new one). Log lines for that request, and for any job it enqueued, carry the same ID. Logs are JSON when `NODE_ENV=production` and pretty in dev, and emails, tokens and cookies are redacted. (`test`)
- **AC-4**: every failed request returns `application/problem+json` with `type`, `title`, `status`, `detail` and a stable `code`. A zod validation failure returns 400 with an `errors` list of field paths and messages. An unexpected error returns 500 with no stack trace or internal message in the body. (`test`)
- **AC-5**: `GET /api/health/live` returns 200 while the process runs. `GET /api/health/ready` returns 200 when Postgres and Redis answer, and 503 naming the failing dependency when one does not. (`test`)
- **AC-6**: the seed creates the customers and products described in `docs/initial-decisions.md` (Seed data), using the brief's structures: `seed-customer-gb@example.com` (GB, GBP) and `seed-customer-ie@example.com` (IE, EUR), and products covering GBP only, EUR only, out of stock with and without `allowSellingWhenOutOfStock`, stock of 1, no category, furniture and electronics. (`test`)
- **AC-7**: settings are seeded with the defaults in `docs/initial-decisions.md` (Admin settings) and read through one service. A value changed in the database is picked up by every running api and worker instance within 15 seconds, with no restart. A value outside its bounds is rejected by the shared zod schema. (`test`)
- **AC-8**: one transaction can span several modules: a test writes rows through two different modules' services plus an audit row and an outbox row inside one transaction, and after a forced rollback none of them exist, while after a commit all of them do. Updating or deleting an `audit_logs` row fails at the database level. `AuditService` can list the rows for a target (for example an order), newest last. (`test`)
- **AC-9**: an outbox row committed in a business transaction becomes an email in Mailpit. A rolled back transaction sends nothing. With the `emailFailureRate` setting at 1, the email job retries with exponential backoff, lands in the dead letter queue after its last attempt, and the outbox row is marked `failed` with its `last_error`. Retrying moves the row from `failed` back to `pending`, and once the rate is back to 0 it ends `sent`. A row already `sent` is never sent again. (`test`)
- **AC-10**: every email type has a seeded default template (subject plus Markdown body) and a declared list of variables. Rendering escapes every value. Saving a template that uses an undeclared variable, or drops a required one, is rejected. An email is rendered once, on its first send attempt, and the rendered subject and body are stored on its outbox row, so retries resend exactly the same content. (`test`)
- **AC-11**: a worker started with `WORKER_QUEUES=email` consumes only the email queue, and `all` consumes every queue. If the worker is killed mid job and restarted, no email is lost: outbox rows stuck in `queued` past a timeout are queued again. (`test`)
- **AC-12**: integration tests use Testcontainers (real Postgres and Redis) and run under `pnpm test` locally and in CI, with Docker as the only requirement. (`test`)
- **AC-13**: with compose up, `pnpm dev` starts api and worker connected to Postgres and Redis, and a test email is visible in the Mailpit web inbox. (`verify`)

## Constraints

- Database client, migrations and seeds live in `packages/server-core`. Apps stay bootstrap only. Root scripts run them.
- Each module owns its own tables. No module's repository reads or writes another module's tables.
- Migrations are SQL files generated by drizzle-kit and committed. Apps never migrate on startup; only `pnpm db:migrate` does, because several instances may start at once.
- Config is read from env once, validated with zod, and injected. No `process.env` reads outside the config code.
- Business code never talks to SMTP. Every email goes through an outbox row written in the same transaction as the change that caused it.
- Redis holds nothing that cannot be rebuilt from Postgres.
- No secrets, tokens or full email bodies in audit metadata or logs.
- Delivery is at least once: a crash between the SMTP send and marking the row `sent` may resend that one email. Everything else is deduplicated on the outbox row's status.
- The outbox row, not Redis, is the record of every email: its status (`pending`, `queued`, `sent`, `failed`), `last_error`, and an optional target (for example the order it belongs to).
- Template Markdown is rendered with raw HTML disabled and the output sanitised. Any preview uses the same renderer.
- Every API route is under `/api`.
- Every API route except health checks has a general rate limit of 300 reads and 60 writes per minute per client (the session when present, else the IP), admins included, on top of the stricter per endpoint limits; over it returns 429 problem details with `Retry-After`.

## Non goals

- Auth, sessions, guards and rate limit rules for specific endpoints (spec 3).
- Admin screens for settings, templates, failed emails and Bull Board (spec 7).
- Coupon, order and payment tables (specs 4 and 5).
- OpenTelemetry, metrics, alerts (documented in the production readiness notes only).

## Decisions

- **Email pipeline is built here, not in spec 5**: magic links (spec 3) are the first email, and one path for every email beats two.
- **Templates live in Postgres as subject plus Markdown with `{{variables}}`**: admins edit them later (spec 7). Values are escaped and the variable list is fixed per email type, so an admin cannot inject markup or scripts.
- **Render once, store on the outbox row**: a template edit affects emails rendered after it, and a retry never changes what the customer receives.
- **One transaction helper for every module (`TransactionRunner.run(fn)` with AsyncLocalStorage, so repositories pick up the current transaction)**: placing an order and paying touch several modules at once, and an explicit transaction argument on every service method would leak into every signature. Runner up: pass `tx` explicitly.
- **Errors use RFC 9457 problem details plus a stable `code`**: a standard shape that web and tests can depend on.
- **Database code lives in server-core, and each module brings its own tables, migrations and seeds in the spec that introduces it**: keeps apps thin and boundaries enforceable. This replaces `apps/api/src/db/seeds/` in `docs/initial-decisions.md`.
- **All API routes under `/api`, and the web dev server proxies `/api`**: browser and API share an origin, so the `SameSite=Lax` cookies of spec 3 work with no CORS credentials.
- **Rate limiting infrastructure (throttler with Redis storage), Helmet, CORS allowlist, body size limit and an Origin check on state changing requests are set up here**: they are cross cutting; endpoint specific limits come with their endpoints.
- **Audit rows are append only, enforced by a database trigger**: the guarantee holds even for code that forgets.

## Left to the builder

Image versions, table and column names, the Markdown renderer, the backoff numbers and attempt count, the stuck row timeout, Testcontainers setup (shared per run or per file), how settings are cached, and the request ID format.

## Context

The brief asks for a design that survives several instances, restarts and temporary failures, and for email that never delays or breaks payment. Postgres is the source of truth and Redis a rebuildable to do list (`docs/initial-decisions.md`). Every later spec needs logging, errors, audit, settings and email, so they land first and once.

## Rationale

A transactional outbox means an email exists only if the business change committed, and the relay plus at least once delivery means it is never lost. Building it before auth costs a little more up front but avoids a second email path. Rendering once and storing the result trades some storage for stable retries and a clear record of what was sent. Problem details is more verbose than a custom envelope, but well known. Keeping database code in server-core adds root scripts that reach into a package, which is the cost of thin apps.

## Follow-up

- [x] Update `docs/initial-decisions.md` (seed location, email pipeline in spec 2, templates) when this spec is built.
