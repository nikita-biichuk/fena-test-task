# Initial decisions

**Status: planning snapshot.** Decisions agreed during planning on 2026-12-04, before any code was written. Decisions that changed during the build are recorded in each spec's `reviews/decisions.md` under `ai-tasks/_root/`, which win over this file where they differ.

## Stack

| Area | Choice |
|---|---|
| Repo | pnpm workspaces monorepo |
| Backend | NestJS (TypeScript, strict), modular monolith |
| Database | PostgreSQL + Drizzle ORM |
| Queues | Redis + BullMQ (Redis also backs rate limits; the settings cache is in process memory, 5 s) |
| Email (local) | Mailpit (local SMTP + web inbox), sent with Nodemailer |
| Logger | pino via `nestjs-pino` (pretty in dev, JSON in prod) |
| Validation and contracts | zod 4 schemas in `packages/shared`, used by Nest via `nestjs-zod` and by the web app (no OpenAPI is generated) |
| Frontend | React + Vite, Feature-Sliced Design |
| UI | Tailwind CSS + shadcn/ui; admin tables with TanStack Table (shadcn data-table pattern). Pages designed with the `ui-ux-pro-max` and `frontend-design` skills. Colors from theme tokens only (`bg-primary`, never `text-[#4535]` or `bg-blue-500`), lint enforced |
| Data fetching | TanStack Query (polling for status changes and the expiry countdown) |
| Routing | React Router |
| Tests | Vitest, Supertest, Testcontainers (real Postgres and Redis) |
| Tooling | ESLint flat config, Prettier, husky + lint-staged, GitHub Actions CI |

## Repo layout

```
apps/
  api/          thin shell: HTTP server bootstrap; stateless, scales horizontally
  worker/       thin shell: Nest application context, no HTTP; queue consumers and scheduled jobs
  web/          React SPA: storefront, customer account, /admin
packages/
  server-core/  all backend modules, shared by api and worker
  shared/       zod schemas, DTO types, typed audit actions, money/VAT helpers
docs/
ai-tasks/       specs
```

API and worker load modules from `packages/server-core`; each app imports a different module set. Node 24 LTS, pnpm 10. Commits follow conventional commits, enforced by commitlint.

## Backend module layout

Backend code in `packages/server-core/src/` has two parts: `infrastructure/` (technical plumbing) and `modules/` (business). Tests that span modules and their helpers live outside `src/`, in `packages/server-core/test/`.

```
packages/server-core/
  src/
    infrastructure/<name>/   config, database, redis, queue, logging, errors, security, health, idempotency
      index.ts               public surface; the only file modules and other infrastructure import
    modules/<name>/
      index.ts               public surface; other modules import only this
      <name>.module.ts
      <name>.controller.ts   HTTP + DTO validation
      <name>.service.ts      use cases, transactions, audit and outbox writes
      <name>.repository.ts   Drizzle queries
      <name>.schema.ts       the module's own tables (Drizzle); migrations live in packages/server-core/drizzle
      <name>.seed.ts         the module's seed, when it has one
      domain/                pure logic (pricing, state machines); unit-tested
      jobs/                  BullMQ processors, registered only in the worker
    roots/                   the root modules of the api and the worker
  test/
    integration/             *.int.test.ts tests that span modules
    helpers/                 Testcontainers setup, test app, shop and Mailpit helpers
```

Modules: auth, admin-accounts (the admin identities, table `admins`), catalog, customers, coupons, orders, payments, refunds, notifications (outbox and email templates), audit, settings, admin. Infrastructure (spec 2): config, logging, database (connection and `TransactionRunner`), redis, errors (problem details), security (rate limit and Origin check), health, queue (BullMQ wiring) and idempotency. `admin` is one module grouped into subfolders by area (orders, catalog, coupons, emails, settings, audit, dashboard, refunds, queues); every `/api/admin/*` controller lives in it, thin, calling the owning module's exported service. Unit tests stay next to their code.
Boundaries are enforced by lint (`eslint-plugin-boundaries`, each rule proven by fixtures in `tools/lint-tests`): a module imports another module or an infrastructure folder only through its `index.ts`; infrastructure folders import each other only through `index.ts`; infrastructure never imports `modules/`; nothing under `src/` imports `test/`; only the roots import `modules/admin`.

## Frontend layout

FSD layers `app / pages / widgets / features / entities / shared`, enforced by Steiger. Each slice exposes only its `index.ts`.

### Segments

Every slice uses the same segment names. Steiger rejects names like `components`, `hooks`, `types` or `utils`.

| Segment | Holds |
|---|---|
| `ui` | React components |
| `model` | types, re-exported contracts, client state, hooks over that state |
| `api` | server calls: query options (reads) or mutations (writes) |
| `lib` | pure helpers for this slice (mappers, formatters) |
| `config` | constants, label maps, route paths |

### What goes where

| Place | Contents |
|---|---|
| `shared/api` | the one HTTP client (base URL, JSON, error mapping to a typed error) and the `QueryClient`. No business endpoints. The only place that calls `fetch`. |
| `shared/config` | env read once from `import.meta.env`, route paths, app wide constants |
| `shared/lib` | generic helpers (`cn`, date formatting); money and VAT helpers come from `@fena-test-task/shared` |
| `shared/ui` | shadcn components only, no business meaning |
| `entities/<x>/model/types.ts` | re-exports the entity's zod schemas and types from `@fena-test-task/shared`, plus any view only types |
| `entities/<x>/api` | the read side: `<x>-keys.ts` (query key factory) and `<x>-queries.ts` (`queryOptions(...)` per read). Callers use `useQuery(orderQueries.detail(id))`. |
| `entities/<x>/ui` | presentational pieces of the thing (`OrderStatusBadge`, `ProductCard`), no actions |
| `features/<action>/api/<action>-mutation.ts` | the `useMutation` for one user action; on success it invalidates the entity keys it affects |
| `features/<action>/ui` and `model` | the button or form for that action, and its form schema and state |
| `widgets` | blocks that compose features and entities (layouts, order summary panel) |
| `pages` | one per route: reads route params, composes widgets |
| `app` | providers, router, global styles |

### Rules

- Slice groups (FSD v2.1): where related slices grow, a folder groups them by area, `pages/{shop,account,auth,admin}/<page>` and `features/auth/<action>`. The group holds no code and no `index.ts`; each slice inside keeps its own `index.ts` and is imported by its full path (`@/pages/shop/cart`). Slices in one group never import each other. Entities and widgets stay flat. Steiger accepts the nesting with its recommended config.
- Reads shared by two or more pages live in entities, writes shared by two or more pages live in features; one page keeps its own in its `api/` segment. A feature is named for the user action (`features/apply-coupon`, `features/pay-order`), not the entity.
- Contracts are never redefined in the web app; they come from `@fena-test-task/shared` through the entity's `model`.
- Entities do not import each other. When a view needs two entities, compose them in a widget or feature. The one exception is an `@x` public API (`entities/product/@x/order`, for the product icon on an order line).
- Colors come only from theme tokens, so the palette changes in `src/app/styles/index.css` alone. No literal colors and no Tailwind palette classes (lint enforced).
- Every enabled button and clickable control shows a pointer cursor on hover.
- Controls are shadcn components; no native select or date input (lint enforced). The palette is shadcn's neutral theme with deep navy as the action color, and its contrast is checked by a script in both themes.
- The app supports light and dark themes (default follows the system, a toggle in the header switches and remembers the choice); every color works in both.

## Infrastructure (local)

- `pnpm infra:up`: Postgres, Redis, Mailpit (`docker-compose.yml`). `pnpm bootstrap` copies each `.env.example` to `.env` beside it, starts the compose services, migrates and seeds.
- Redis runs with `--appendonly yes --maxmemory-policy noeviction`.
- Postgres is the source of truth. Redis is a disposable to-do list; every job can be rebuilt from Postgres state.

## Workers

One worker app; queues can be split across deployments with `WORKER_QUEUES`.

| Job | Trigger | Responsibility |
|---|---|---|
| `order-expiry` | Delayed job until the order's `expires_at`, `jobId = orderId` | Expire the order if still pending; release stock and coupon; audit |
| `expiry-sweeper` | Repeatable, every minute | Expire pending orders past `expires_at` whose job was lost |
| `maintenance-sweeper` | Repeatable, every hour | Delete, in small batches, sessions expired or revoked over 7 days ago, login tokens used or expired over a day ago, outbox rows sent over 90 days ago and expired idempotency keys |
| `outbox-relay` | Repeatable, every few seconds | Move pending outbox rows to the email queue; re-queue rows stuck in `queued` |
| `email` | Queue | Send via SMTP; retry with a capped exponential backoff; dead-letter queue after the last attempt; mark outbox row `sent` |
| `refunds` | Queue, after admin approval and simulated outcome | Call the mock provider; complete or fail the refund; queue refund email; a sweeper re-queues refunds stuck in `processing` |

Delivery is at least once, so every handler is idempotent.

## Customer flow

1. Products page with cart (multiple products, quantities).
2. Guests choose GB/£ or IE/€ in the header (default GB). Logged-in customers always see their own currency.
3. Checkout: guests enter email first. Unknown email: "No account found for this email. Use the email registered with your account." Then coupon, then a live price breakdown from a quote endpoint. If the customer's currency differs from the one shown, prices are re-quoted with a notice.
4. Place order: order created as pending payment.
5. Order page: countdown to the order's `expires_at` (10 minutes by default), **Pay (success)** and **Pay (fail)** buttons. A failed attempt keeps the order payable until expiry.
6. After payment a guest is offered "Log in to track your orders", which sends a magic link.
7. Account area (logged in): overview, my orders, my payments, my refunds and settings (name, delivery country and currency, with the email read only).
8. Expired orders stay visible with an Expired badge. No expiry email. **Reorder** creates a new order with the same items, re-priced and re-validated.

## Business rules and assumptions

- **Currency** comes from `customer.orderCurrency`. A product with no price in that currency cannot be bought.
- **VAT**: GB 20%, IE 23%, from `customer.deliveryCountry`. The order stores the VAT rate and its totals (subtotal, discount, net, VAT, total); each line stores its net, VAT and total. Stored values are never recalculated, so receipts and refunds always match what was charged.
- **Pricing**: prices are excluding VAT, in minor units, integers only. Discount is applied before VAT. Calculation is per line with half-up rounding, then summed. The server always recalculates; the client never sends prices.
- **Snapshots**: product name, unit price, VAT rate and discount are copied onto the order lines.
- **Coupons**: one coupon per order. `category: null` applies to all lines, otherwise only to lines in that category. Expired coupons and coupons not assigned to the customer are rejected.
- **Stock**: reserved at order creation (`SELECT … FOR UPDATE`), released on expiry and refund. `allowSellingWhenOutOfStock` allows stock to go negative.
- **Customer counters**: `completedOrdersCount` +1 on payment, `abandonedOrdersCount` +1 on expiry. A refund does not change counters.
- **Expiry vs payment**: both use a guarded `UPDATE … WHERE payment_status = 'pending'`; exactly one wins.
- **Idempotency**: order placement, pay and refund request endpoints (and the admin's order actions) take an `Idempotency-Key`; the stored response is returned on repeat.
- **One successful payment per order**, enforced by a partial unique index.
- **Refunds**: full refunds only, within `refundWindowDays` of payment (30 by default).
- Order status is one field, `payment_status`: `pending | paid | expired` (spec 4), spec 6 adds `refunded`. Spec 4 also settled the quote fingerprint, the private order link and the coupon expiry column (`coupons.expires_at`).

## Coupons (extended data model)

- `coupons`: code, discount percentage, category, expiry, `maxRedemptions` (null = unlimited).
- `customer_coupons`: which customer may use which coupon.
- `coupon_redemptions`: coupon, customer, order, status `reserved → consumed | released`.
- The seed converts the provided per-customer coupons into these tables. Documented as an extension of the provided structures.

## Payments and refunds (simulated)

- `PaymentProvider` interface with `MockPaymentProvider`. All results go through one `payments.handleResult()`, so a webhook handler could be added later.
- Each payment attempt is its own row.
- Simulation controls (pay success/fail, refund success/failure) are always shown. In production they would be removed along with the mock provider.
- Refund flow: customer requests (`requested`) → admin approves or rejects → admin clicks **Simulate refund success** or **Simulate refund failure** → refund job runs in the worker → `refunded` or `refund_failed`. After failure the admin can retry with the same buttons.

## Email and outbox

- Payment success and the outbox row are written in one transaction.
- Outbox row status: `pending → queued → sent`.
- Payment never waits for email; email failures never change payment or order status.
- Failed emails (DLQ) are visible in admin with a Retry button per row and a confirmed Retry all (up to 200 at a time), driven by outbox rows marked `failed`.
- Built in spec 2, so magic links (spec 3) use the same path.
- Business code writes a row with `OutboxService.enqueue` inside its transaction. The worker's `outbox-relay` (every 3 s) moves `pending` rows to the `email` queue and puts rows stuck in `queued` for 5 minutes back to `pending`. After the last attempt (10, backoff 30 s doubling to at most 30 minutes, so about two hours; a login link gets 5) the row becomes `failed` and an entry goes to the `email-dlq` queue.
- Templates: each email type has an admin editable template (subject plus Markdown with `{{variables}}`, a fixed variable list per type, values escaped, raw HTML off). An email is rendered once on first send and stored on its outbox row, so retries resend the same content.
- Refund emails go out when a refund completes or is rejected; a failed attempt stays internal.

## Auth

- Magic-link login for customers and admins (passwordless).
- Token: 32 random bytes, only a SHA-256 hash is stored, single use, 15-minute expiry.
- Session: httpOnly, Secure, SameSite=Lax cookie; sessions in Postgres so logout revokes them.
- Guards: `CustomerGuard`, `AdminGuard`, and ownership checks on every customer read.
- Login page always says "If an account exists, we've sent a link". Checkout must reveal unknown emails (brief requirement), mitigated by rate limiting and audit rows.
- `AUTH_LOG_MAGIC_LINKS=true` also prints links to the console.

## Admin

- Separate `admins` table. Admins cannot buy.
- First admin (`seed-admin@example.com`) is created by the seed script. No bootstrap endpoint.
- Pages: dashboard (orders by status, conversion, refund rate, failed emails, revenue **per currency**), orders with detail and timeline, transactions (payment attempts), refunds queue (approve/reject + simulate outcome), customers (editable), products (editable), coupons (create, expire, assign, usage), audit log, failed emails with retry, settings, email templates, link to Bull Board.
- Customer edit guard: currency and country cannot change while the customer has a pending order. Every edit is audited with before/after values.
- Product edit guard: stock edits account for stock reserved by pending orders.
- Customer and product editing go beyond the brief on purpose; admin is the last spec so it can be trimmed.

## Audit log

Append-only `audit_logs` table, written in the same transaction as the change.

| Column | Notes |
|---|---|
| `id`, `occurred_at` | |
| `category` | `auth`, `order`, `payment`, `refund`, `coupon`, `notification`, `customer`, `product`, `system` |
| `action` | e.g. `order.created`, `auth.login_link_requested`; typed union in `packages/shared` |
| `outcome` | `success`, `failure` |
| `actor_type`, `actor_id` | `customer`, `admin`, `system`, `anonymous` |
| `target_type`, `target_id` | Convention: if the event relates to an order, the target is the order |
| `request_id` | Same ID as pino logs |
| `metadata` | jsonb, typed per action: `changes`, `actorLabel`, `ip`, `userAgent`, attempt, amounts, errors |

Indexes: `(target_type, target_id, occurred_at, id)`, `(occurred_at, id)`, `(category, occurred_at, id)`, `(actor_type, actor_id, occurred_at, id)`, each ending in `id` because the list pages by cursor on (`occurred_at`, `id`).
No secrets in metadata. Written explicitly in services, not by an HTTP interceptor.

## Protection

- Rate limiting: every API route except the health checks has a general limit of 300 reads and 60 writes a minute per client (the session when there is one, else the IP, admins included), counted in Redis so it holds across instances; over it is 429 with `Retry-After`. On top of it, stricter limits on magic-link requests, session routes, checkout email lookup, quote, place and pay (`@nestjs/throttler` and `RateLimiter`, both Redis backed).
- Lists: every list pages by cursor (keyset on the sort column and the ID), `?cursor=&limit=` (default 20, at most 100), answered as `{ items, nextCursor, prevCursor }` with no page numbers or totals; a cursor is opaque and bound to its sort and filters, anything else is 400 `INVALID_CURSOR`; each sort has a composite index ending in `id`.
- zod validation on every input, Helmet, CORS allowlist, body size limit, SameSite cookies + Origin check for CSRF.

## Logging and observability

- pino JSON logs; `x-request-id` on every request, passed into job data; redaction of emails, tokens and cookies.
- Production only (documented, not built): OpenTelemetry tracing, Prometheus metrics (latency, error rate, queue depth, job failures, outbox lag), alerts (DLQ not empty, outbox lag > 1 min), liveness and readiness probes.

## Seed data

Re-runnable scripts (upsert by natural key) in `packages/server-core` (changed in spec 2: apps stay bootstrap only), added by each module in the spec that introduces it: `customers`, `products`, settings and templates (spec 2), `admins` (spec 3), `coupons` (spec 4). Settings and templates are inserted only when missing, so reseeding never overwrites admin edits.
Commands: `pnpm db:seed`, `pnpm --filter @fena-test-task/server-core db:seed:<name>` (`admins`, `customers`, `coupons`, `products`, `settings`, `templates`), `pnpm db:reset`. An existing customer keeps its order counters and an existing product keeps its stock when reseeded.

- Customers: `seed-customer-gb@example.com` (GB/GBP), `seed-customer-ie@example.com` (IE/EUR).
- Admin: `seed-admin@example.com`.
- Products cover: GBP-only price, EUR-only price, out of stock with and without `allowSellingWhenOutOfStock`, stock of 1, `category: null`, furniture, electronics.
- Coupons: `WELCOME10` (10%, any, both), `FURNITURE20` (furniture, GB), `ELECTRO15` (electronics, IE), `ONCE50` (single use, GB), `OLD25` (expired, GB).

## Environment flags

Env holds infrastructure and dev switches only. Business rules live in admin settings. Each process has its own `.env.example` (and `.env`, git ignored) beside it and reads only what it needs:

| File                           | Variables                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/.env.example`        | `NODE_ENV`, `PORT`, `LOG_LEVEL`, `WEB_ORIGIN`, `TRUST_PROXY` (optional), `DATABASE_URL`, `REDIS_URL`, `AUTH_LOG_MAGIC_LINKS`                       |
| `apps/worker/.env.example`     | `NODE_ENV`, `LOG_LEVEL`, `WORKER_QUEUES`, `DATABASE_URL`, `REDIS_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` (no `PORT`, no `WEB_ORIGIN`)         |
| `apps/web/.env.example`        | `VITE_API_URL` (default `http://localhost:8888/api`)                                             |
| `packages/server-core/.env.example` | `NODE_ENV`, `DATABASE_URL`: the database scripts only                                                                                      |

The api, the worker and the database scripts each validate their own variables with zod at startup (`packages/server-core/src/infrastructure/config`, one schema per process built from shared database, Redis, SMTP and logging pieces); the web app validates its `import.meta.env` in `shared/config`. `pnpm setup:env` copies every `.env.example` to `.env` when that `.env` is missing.

## Admin settings

Business rules an admin can change at runtime on a Settings page.

| Setting | Default | Bounds |
|---|---|---|
| `orderExpiryMinutes` | 10 | 1–60 |
| `refundWindowDays` | 30 | 1–365 |
| `vatRates` | GB 20, IE 23 | 0–100 |
| `maxQuantityPerLine` | 99 | 1–999 |
| `emailFailureRate` (simulation) | 0 | 0–1 |

- Stored in a `settings` table (key, jsonb value, updated_at, updated_by), validated by a zod schema in `packages/shared`. Seeded with defaults.
- Read through `SettingsService` with a short in-memory cache (5 s, well inside the 15 s the spec allows), so every API and worker instance picks up changes without a restart.
- Every change is audited with before/after values.
- Changes apply to new orders only: an order stores its own `expires_at` and VAT rate when it is created.

## Spec plan

1. **Scaffold**: monorepo, apps, shared package, tooling, lint rules (boundaries + Steiger), Tailwind + shadcn, router shell, CI. No DB, no Redis, no logic.
2. **Infrastructure**: docker compose, env validation, logger, error format, Drizzle schema + migrations + seeds, BullMQ wiring, health, audit log, settings, email pipeline (outbox, worker, DLQ, templates).
3. **Auth**: magic link for customers and admins, sessions, guards, login UI.
4. **Catalog and ordering**: products, currency switch, cart, quote, checkout, order creation, order page, my orders.
5. **Payments and lifecycle**: mock payments, idempotency, expiry job + sweeper, confirmation email, reorder, timeline, my payments, E2E test.
6. **Refunds**: request, admin approval and refunds queue page, simulated outcome, refund worker, emails.
7. **Admin panel**: dashboard, orders, transactions, customers, products, coupons, audit log, failed emails, settings and email templates.

Then docs: README, architecture diagram, decisions, AI usage.

## Testing

| Layer | Type | Scope |
|---|---|---|
| `domain/` (pure logic) | Unit (Vitest) | Many, fast |
| API and workers | Integration (Supertest + Testcontainers with real Postgres and Redis) | Most of the value |
| Full app in a browser | E2E (Playwright) | 1–2 tests |
| Web | Component (Vitest + Testing Library) | Checkout form and price breakdown only |

No unit tests of controllers or repositories with mocks. Worker tests call job handlers directly against the real database; one test checks the delayed expiry job is scheduled.

**Unit scenarios**
- Pricing: GBP vs EUR, GB 20% vs IE 23% VAT, discount before VAT, half-up rounding, category coupon only on matching lines.
- Coupon rules: expired, not assigned to the customer, wrong category, single use already used.
- Status machine: allowed and forbidden transitions (e.g. no refund of an expired order).

**Integration scenarios**
- Unknown email returns 404 "no account found".
- Product with no price in the customer's currency is rejected.
- Last item in stock: two parallel orders, exactly one succeeds.
- Expiry vs payment race: exactly one wins.
- Paying twice with the same idempotency key returns the same result and creates one payment.
- Email failure: order stays paid, job retries, outbox row ends `sent`.
- Expiry job releases stock and coupon and increments `abandonedOrdersCount`; the sweeper catches an order whose job is missing.
- Refunds: a customer cannot refund another customer's order; approval is required; failure then retry ends `refunded`.
- A customer cannot read another customer's order.

**E2E scenario**
- Browse → cart → checkout → pay → see the paid order.

## Not doing

Microservices, Kafka, event sourcing, CQRS, GraphQL, Kubernetes manifests, real payment or email providers, partial refunds, expiry emails.

## Seed data source

No seed data file was provided. Seed data is written by hand to match the data structures in the brief (sections 6.1 and 6.2) and to cover every business rule listed under Seed data.
