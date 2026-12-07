# Architecture overview

## Processes

| Process | Entry | Loads | Notes |
| --- | --- | --- | --- |
| API | `apps/api/src/main.ts` | `roots/api.module.ts` | HTTP under `/api`, port 8888. Never registers a queue processor |
| Worker | `apps/worker/src/main.ts` | `roots/worker.module.ts` | No HTTP port. The only root that loads `jobs/` submodules. Consumes the queues named in `WORKER_QUEUES` |
| Web | `apps/web` | Vite SPA | Calls the API at `VITE_API_URL` with credentials, no proxy |

Both backend processes are stateless: sessions, jobs, counters and idempotency answers live in Postgres or Redis. Any number of each can run.

## Package layout

- `packages/server-core/src/infrastructure/<name>/`: technical plumbing (config, database, redis, queue, logging, errors, security, health, idempotency). Never imports `modules/`.
- `packages/server-core/src/modules/<name>/`: one bounded context each. Layout: `index.ts` (only import surface), `<name>.module.ts`, `.controller.ts`, `.service.ts`, `.repository.ts`, `.schema.ts` (its tables), `domain/` (pure logic), `jobs/` (processors, worker only).
- `packages/shared`: zod contracts and helpers. No Node, Nest or React imports.
- Apps import only `@fena-test-task/server-core` (backend) or `@fena-test-task/shared` (web).

## Boundary rules (lint enforced, proven in `tools/lint-tests`)

- Import another module or infrastructure folder only through its `index.ts`.
- A module never queries another module's tables. Call its exported service; store plain IDs.
- Only the roots import `modules/admin`.
- `src/` never imports `test/`.
- No `process.env` outside `infrastructure/config` (tests excepted).

## Table ownership

| Module | Tables |
| --- | --- |
| customers | `customers` |
| admin-accounts | `admins` |
| auth | `login_tokens`, `sessions` |
| catalog | `products` |
| coupons | `coupons`, `customer_coupons`, `coupon_redemptions` |
| orders | `orders`, `order_lines` |
| payments | `payment_attempts` |
| refunds | `refunds` |
| notifications | `email_outbox`, `email_templates` |
| tickets | `support_tickets` |
| audit | `audit_logs` |
| settings | `settings` |
| infrastructure/idempotency | `idempotency_keys` |

Real foreign keys exist only inside a module (order lines to orders, the coupon tables). Cross-module links are plain ID columns checked by services.

## Data flow at a glance

```
browser ──HTTP──► API ──tx──► Postgres ◄──tx── Worker ──► SMTP
                   │                              ▲
                   └──add job──► Redis (BullMQ) ──┘
```

- The API writes business rows, audit rows and outbox rows in one transaction, then may add a job (expiry, refund) after commit.
- The worker consumes jobs; each job carries only IDs and re-reads Postgres.
- Sweepers (repeating jobs) rebuild anything Redis lost.

## Where to read next

- [request-lifecycle.md](request-lifecycle.md): what happens to one HTTP request.
- [concurrency.md](concurrency.md): transactions, locks, lock order, guarded updates, idempotency.
- [background-jobs.md](background-jobs.md): every queue and its safety net.
