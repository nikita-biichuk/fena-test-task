# packages/server-core

## Overview

Every backend module and infrastructure folder lives here. `apps/api` and `apps/worker` are thin shells that load one of the two root modules from this package. Consumed as TypeScript source: each backend app compiles it into its own `dist` with SWC.

## Key files

| File                         | Owns                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`               | public entry: root modules, `configureApi`, `runMain`, `AppConfig`, shutdown                                                                   |
| `src/roots/api.module.ts`    | modules loaded by the HTTP process                                                                                                             |
| `src/roots/worker.module.ts` | modules loaded by the worker, the only root module that loads `jobs/` submodules                                                               |
| `src/bootstrap.ts`           | `configureApi` (prefix, Helmet, CORS, body limit, logger), `runMain` (exit 1)                                                                  |
| `src/shutdown.ts`            | SIGTERM and SIGINT handling for both apps                                                                                                      |
| `src/infrastructure/`        | config, database, redis, queue, logging, errors, security, health, idempotency: technical plumbing, no business rules, each with an `index.ts` |
| `src/modules/`               | business modules: audit, settings, notifications, customers, catalog, admin-accounts, auth, coupons, orders, payments, refunds, admin          |
| `drizzle/`                   | generated SQL migrations (committed) and `drizzle.config.ts` beside it                                                                         |
| `src/cli/`                   | `db:migrate`, `db:seed`, `db:reset`, `email:test`, run with `tsx`, Nest free                                                                   |
| `test/helpers/`              | Testcontainers global setup, per file test environment, app, Mailpit and shop (`createShopHarness`) helpers; never compiled into an app        |
| `test/integration/`          | `*.int.test.ts` tests that span modules (HTTP, transactions, email pipeline, scripts); never compiled into an app                              |

## Commands

```bash
pnpm --filter @fena-test-task/server-core test       # needs Docker (Testcontainers)
pnpm --filter @fena-test-task/server-core typecheck
pnpm --filter @fena-test-task/server-core db:generate   # new migration from the *.schema.ts files (add --custom for raw SQL)
pnpm --filter @fena-test-task/server-core db:migrate    # also from the root: pnpm db:migrate
pnpm --filter @fena-test-task/server-core db:seed       # also from the root: pnpm db:seed
pnpm --filter @fena-test-task/server-core db:seed:<name>   # one seed: admins, customers, coupons, products, settings or templates
pnpm --filter @fena-test-task/server-core db:reset      # also from the root: pnpm db:reset (refuses NODE_ENV=production)
pnpm --filter @fena-test-task/server-core email:test [address]   # queue a test email; shows up in Mailpit when the worker runs
```

## Conventions

Config (`src/infrastructure/config`): one zod schema per process, built from shared pieces (logging, database, Redis, SMTP), each requiring only what that process reads: `apiEnvSchema` (`ApiConfig`: port, origins, proxy, login link logging), `workerEnvSchema` (`WorkerConfig`: SMTP, `WORKER_QUEUES`; no `PORT`, no `WEB_ORIGIN`) and `cliEnvSchema` (`CliConfig`: `NODE_ENV` and `DATABASE_URL` only, which is all the `src/cli` scripts read; their env is `packages/server-core/.env.example`). `ConfigModule.forApi()` and `forWorker()` validate their own at boot and provide `AppConfig` (database, Redis, logging; what both share) plus their own class; take `ApiConfig` only in code the api loads and `WorkerConfig` only in code the worker loads (the `WorkerRunner` lives in `QueueWorkerModule`, loaded by the worker root alone).

Backend code is split in two, both under `src/`. `infrastructure/<name>/` holds technical plumbing (config, database, redis, queue, logging, errors, security, health, idempotency) and never imports `modules/`; `modules/<name>/` holds business modules. Boundaries (lint enforced, proven in `tools/lint-tests`): a module uses another module or an infrastructure folder only through its `index.ts`; infrastructure folders use each other only through `index.ts`; infrastructure never imports `modules/`; nothing under `src/` imports `test/`; only the roots (and tests) import `modules/admin`. Unit tests stay next to their code (`*.test.ts`); integration tests and helpers live in `test/`, which has its own tsconfig include and is never compiled into an app.

Module layout (one bounded context per module; an infrastructure folder has the same shape without `domain/` and `jobs/`):

```
src/modules/<name>/
  index.ts              public surface; the only file other modules and apps import
  <name>.module.ts
  <name>.controller.ts  HTTP + zod DTO validation
  <name>.service.ts     use cases, transactions, audit and outbox writes
  <name>.repository.ts  Drizzle queries only
  <name>.schema.ts      the module's own tables, picked up by drizzle-kit (`src/modules/*` and `src/infrastructure/*`)
  <name>.seed.ts        optional seed, a plain function of a `Database`, exported from index.ts
  domain/               pure logic, no Nest or Drizzle imports, unit tested
  jobs/                 BullMQ processors, in their own submodule
```

- `admin/` is the one module grouped by area (`orders/`, `catalog/`, `coupons/`, `emails/`, `settings/`, `audit/`, `dashboard/`, `refunds/`, `queues/`, `common/`), still one Nest module and one `index.ts`. Every `/api/admin/*` controller lives there, thin, and calls the owning module's exported service (the admin refunds queue is `admin/refunds/admin-refunds.controller.ts` calling `RefundsService`).
- The identity module for admins is `admin-accounts` (table `admins`, `AdminAccountsService`); `admin` is the admin area.
- `index.ts` exports the module, plus the services and types other modules (or a test) actually use. It never exports the repository.
- A module that needs another module's data calls that module's service and stores IDs, never joins its tables in its own repository.
- Only `roots/worker.module.ts` loads `jobs/` submodules (each module's `index.ts` re-exports its jobs module for it), so the API never registers a processor.
- A handler's `setup()` (the repeat schedule of a sweeper or the relay) runs after the worker starts and again every 15 s (`WorkerRunner`, token `QUEUE_SCHEDULE_REFRESH_MS`), so a schedule lost to a Redis flush comes back without a restart; keep it idempotent (fixed scheduler ID).
- Job handlers are idempotent: delivery is at least once. A queue consumer is a provider with `@QueueProcessor('<queue>')` (`infrastructure/queue`); it starts only when its queue is in `WORKER_QUEUES`. Queue names live in `@fena-test-task/shared`. BullMQ job IDs cannot contain `:`.
- Database: tables live in `<name>.schema.ts` of the module that owns them; run `pnpm db:generate`, commit the SQL, apply with `pnpm db:migrate`. Never migrate on app startup. A module reads another module's data only through its service.
- Transactions: wrap a use case in `TransactionRunner.run(fn)`; repositories use `DatabaseService.db`. Write the audit row (`AuditService.record`) and any outbox row (`OutboxService.enqueue`) inside it. Audit rows are append only (trigger).
- Email: add a type in `@fena-test-task/shared` (`EMAIL_TEMPLATE_DEFINITIONS`), then a seed inserts its template. Rendered once on first attempt, stored on the outbox row, retries resend that content.
- Settings are read through `SettingsService` (5 s cache), never straight from the table. Errors: throw `DomainError` subclasses from `infrastructure/errors`; the one filter formats them.
- Logs: use the Nest `Logger`; the request ID reaches every line, audit row and job automatically. Never log emails, tokens or cookies.
- Auth: another module protects its routes by importing `AuthModule` and using `@UseGuards(CustomerGuard)` or `@UseGuards(AdminGuard)` with `@CurrentPrincipal()` (an admin on a customer route is 403, a customer on an admin route is 403, no session is 401). Read a customer's record through `assertOwnedBy(record, principal)`, which answers 404 for another customer's. Login tokens and session IDs are stored as SHA-256 hashes only; `email_outbox` rows drop the link of a `secret` template variable once sent. `AUTH_LOG_MAGIC_LINKS=true` also logs login links (local only).
- Rate limits that depend on a value in the body (an email) use `RateLimiter.consume` from `infrastructure/security` (Redis, fixed window, 429 with `Retry-After`); plain per route limits use `@Throttle`.
- Orders (spec 4): all money is computed in `modules/orders/domain/pricing.ts` (integer minor units, discount before VAT, each line rounded half up, totals are sums of lines); the VAT and rounding helpers live in `@fena-test-task/shared` (`common/money.ts`). Stored order and line amounts are snapshots and are never recalculated. `OrdersService.place` runs in one transaction and takes locks in a fixed order: products in ascending ID order (`CatalogService.lockForOrder`), then the coupon row (`CouponsService.use` with `lock: true`), then writes the order. Any later flow that touches stock or a redemption (expiry, refund) must lock in that same order. Read settings before opening the transaction (a settings reload needs its own pool connection). The coupon row is locked only when the coupon has `maxRedemptions`.
- `catalog` keeps its HTTP list in `CatalogHttpModule` (loaded by `ApiModule` only), so `CatalogModule` itself needs no Redis or auth and tests can load it alone.
- A route open to guests and customers uses `OptionalSessionGuard` with `@OptionalPrincipal()` (never refuses). A guest reads an order with its private token (`X-Order-Token` header, only the SHA-256 hash is stored on `orders.access_token_hash`); a wrong token or another customer's order is 404.
- Guest checkout email checks (lookup, guest quote, guest order) are rate limited per IP in `orders/domain/checkout-limits.ts`; an unknown email always costs the strict 10 a minute budget. For a guest (no session) a coupon that is not assigned is answered as `COUPON_UNKNOWN`. `POST /orders` needs an `Idempotency-Key` (`OrdersService.place` runs under `IdempotencyService.execute`, endpoint `orders.place`, scoped to the customer; the stored response holds no private token, a replay gets a new one). `GET /orders`, `/payments` and `/refunds` take `page` (50 per page, `customerListQuerySchema`).
- Seeds that need another module's IDs take them as arguments (the coupon seed gets customer IDs from `findCustomerIdsByEmail`, wired in `src/cli/seeds.ts`); `customers` must be seeded before `coupons`.
- Payments and lifecycle (spec 5): `orders/OrderLifecycleService` owns the status changes; `OrderAccessService` (internal to orders, not in `index.ts`) owns the access check and order reads, and payments only gets the narrow `findPayTarget` (`{ id, customerId }`) from the lifecycle service, never the order row. `PaymentsService.pay` checks access (404), then `IdempotencyService.execute` claims the key and, inside the work, the rate limit (10 per order per minute) is charged, so a replay costs no token (the key is claimed and committed first; duplicate in flight 409, same key other body 422, a claim older than its 60 s lease runs again only with the same body, keys live 24 hours, an error frees the key; call it outside a transaction, it throws inside one), and runs one transaction: `lockForPayment` (`FOR UPDATE` on the order row, kept through the `PaymentProvider` call), (a pending order past `expires_at` by the database clock is expired right there with `trigger: payment` and answers 409 `ORDER_EXPIRED`), then `handleResult` (the one path for every provider result: attempt row, audit, and on success `markPaid`, coupon `consumed`, `completedOrdersCount`, confirmation outbox row). `payment_attempts` has a partial unique index, so an order has one `succeeded` attempt.
- Expiry (spec 5): `OrderExpiryScheduler` adds the delayed `order-expiry` job after `place` commits (`jobId` = order ID, delay from the database clock). `expire()` is a guarded update on `pending` past `expires_at`, then stock back, redemption `released`, `abandonedOrdersCount`, audit, no email. A job that wakes before the database says the order is due (`not_due`) is moved back to delayed for the remaining time. The `expiry-sweeper` queue (every 60 s) catches lost jobs and deletes expired idempotency keys. Lock order for a flow on an existing order: the order row, products in ascending ID order, the redemption, the customer.
- The order timeline is built from audit rows by `orders/domain/timeline.ts` from a whitelist of fields; an audit action that should appear there needs a case in it. `notification.email_sent` rows carry `emailType` so the confirmation can be told from other emails about an order. Reorder (`OrderReorderService`) only answers a cart plan; checkout places the order.
- Refunds (spec 6): `refunds/` owns the `refunds` table and three Nest modules: `RefundsModule` (api: the customer's `POST /orders/:id/refund` with an `Idempotency-Key` scoped `orders.refund`, `GET /orders/:id/refund`, `GET /refunds`; the admin's `/admin/refunds` list, approve, reject and simulate are `admin/refunds/admin-refunds.controller.ts`, calling `RefundsService`), `RefundsCoreModule` (repository, `RefundJobScheduler`, `RefundProcessingService`; no HTTP, loaded by api and worker) and `RefundsJobsModule` (worker only: the `refunds` job and the `refund-sweeper`). The state machine is `refunds/domain/refund-state.ts` (requested to approved or rejected, approved to processing, processing to refunded or refund_failed, refund_failed back to processing); every change is a guarded update that names the statuses it may start from (`allowedSources`), and a partial unique index allows one refund per order that is not `rejected`. The admin's simulate click moves the refund to `processing` and stores the picked outcome on the row in the same update; the job reads it from there and the sweeper only puts a stuck refund back on the queue (the job carries only the refund ID, its job ID names refund and attempt). `refund_completed` and `refund_rejected` go to the email on the order (`OrderLifecycleService.findEmail`), like the confirmation. `RefundProcessingService.process` locks the order row (`OrderLifecycleService.lockForRefund`), then the refund row, asks `PaymentProvider.refund` (the same provider seam as pay, from the worker friendly `PaymentProviderModule`), and `handleResult` is the one path for results: success marks the order `refunded` with the stock back once (`OrderLifecycleService.markRefunded`; the coupon redemption stays `consumed`, the customer counters are not touched), audits and queues `refund_completed`; failure records the reason and sends no email. `rejected` also emails (`refund_rejected`). The sweeper puts refunds `processing` for more than 60 s (database clock) back on the queue. The window counts from `orders.paid_at` (database clock) with `refundWindowDays` read at the request. A customer sees a `refund_failed` refund as `processing` (`customerStatusOf`). Audit rows of refund steps target the order and carry `refundId`; the three admin steps (`refund.approved`, `refund.rejected`, `refund.processing`) also carry `changes` with the status before and after (and the reason on a rejection), and take an `AuditActor` from `adminActor(principal)` (`auth`) like every admin write.
- Admin panel (spec 7): `admin/` (api only, loaded by `ApiModule`, grouped into area subfolders) owns no tables. Its controllers under `/api/admin/*` all use `@UseGuards(AdminGuard)` (a test reads every route from the running app and proves 401 for a visitor and 403 for a customer), and call each module's exported service. Admin writes are methods of the owning service (`CustomersService.updateByAdmin`, `CatalogService.updateByAdmin`, `CouponsService.createByAdmin|expireByAdmin|assignByAdmin`, `SettingsService.updateMany`, `EmailTemplatesService.update|reset`, `OutboxService.retry`) and write their audit row in the same transaction with `changes` before and after. Admin reads: `OrdersAdminService`, `PaymentsAdminService`, `AuditService.list`. Lists take `page`, `pageSize`, `sort`, `dir` and filters (shared zod schemas; the refunds queue takes only `status`, `page` and `pageSize`, because open refunds always come oldest first) and sort and page in SQL with an ID tie break; use `dayRange`, `withinLastDays`, `containsPattern` and `startsWithPattern` from `infrastructure/database`. Dashboard formulas are in `admin/dashboard/dashboard.service.ts` (paid includes refunded orders; revenue per currency is paid in the window minus refunded in the window, never summed). A customer edit locks the customer row `FOR UPDATE` and refuses a country or currency change with a pending order; `OrdersService.place` takes `FOR KEY SHARE` on the customer last (after products and the coupon) and answers 409 `CUSTOMER_CHANGED` if the region changed. An absolute stock edit takes the product lock orders use (`lockByIds`). Bull Board (`@bull-board/api` and `@bull-board/express`, pinned in the catalog and in api, worker and server-core) is `admin/queues/QueuesBoardController` at `/api/admin/queues` behind the guard, read only (`readOnlyMode`, writes answer 405). The order search by a full ID or the 8 character number uses the primary key. Admin tests are `test/integration/admin-*.int.test.ts`.
- Domain events and names follow the business language in `docs/initial-decisions.md` (`OrderPlaced`, `RefundRequested`).

## Gotchas

- A new runtime dependency here must also be added to `apps/api` and `apps/worker` (`tools/lint-tests/src/dependency-parity.test.ts` fails otherwise), because the compiled code resolves packages from each app's `node_modules`.
- Tests use the SWC transform from `scripts/swc-options.mjs`; without it Nest DI by class type silently breaks.
- `src/cli/` runs under `tsx`, which drops decorator metadata, so scripts must not use Nest DI: they take a plain `Database` (see the seed functions and `enqueueEmail`). `src/cli` and every `*.test.ts` are not compiled into the apps, and neither is `test/` (it is outside the source roots of `scripts/backend.mjs`).
- Nest keeps one logger per process, so a test file that checks log output runs a single app (or gives every extra app the same `LOG_DESTINATION` override); a file with a different log setup needs its own file (see `auth-log-links.int.test.ts`).
- `OriginGuard` refuses a state changing request with a session cookie and no `Origin` unless it carries `Sec-Fetch-Site: same-origin|none` or an allowed `Referer`; tests that act as the web app use `browserRequest` from `test/helpers/http.ts` (plain `supertest` has none of the three).
- Integration tests share one Postgres, Redis and Mailpit container set per run. Each file gets its own database (copied from a migrated template) and Redis database number through `createTestEnvironment`, so a file must call its `cleanup`. A new migration is picked up automatically.

## Agent skills

- [nestjs-best-practices](../../.agents/skills/nestjs-best-practices/): `kadajett/agent-nestjs-skills`, modules, DI, security, performance (this file and root `AGENTS.md` win where they differ)

MCP servers: Redis (recommended), Postgres (recommended).

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`
- `ai-tasks/_root/0002-infrastructure/spec.md`
- `ai-tasks/_root/0003-auth/spec.md`
- `ai-tasks/_root/0004-catalog-and-ordering/spec.md`
- `ai-tasks/_root/0005-payments-and-lifecycle/spec.md`
- `ai-tasks/_root/0006-refunds/spec.md`
- `ai-tasks/_root/0007-admin-panel/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
