# Review, feat/final-review (whole application), 2026-12-05

**Reviewed by**: Claude Fable 5.1 (independent whole app review; authors on Sonnet/Opus per spec logs)
**Scope**: the entire application as it stands on `feat/final-review` (identical to `main`): 638 source files across `packages/server-core`, `packages/shared`, `apps/api`, `apps/worker`, `apps/web`, `tools/e2e`, the drizzle migrations, `docker-compose.yml` and `.github/workflows/ci.yml`. Specs 0001 to 0007 and their decision logs were read first; per spec review and tidy findings were not. `pnpm test` was run: 73 files, 776 tests, all green.
**Verdict**: Changes requested

## Summary

This is a well built orders module. The money path is integer only and snapshotted, every state change is a guarded update, the lock order (order row, products ascending, redemption, customer; the coupon row between products and customer on placement) is written down once and honoured by place, pay, expiry, refund, admin stock edit and admin customer edit, and Postgres is the only source of truth so every job (expiry, refund, outbox) recovers from a Redis flush or a worker crash through a sweeper. Idempotency keys are claimed and committed before work, the outbox never blocks payment, the audit log is append only at the database, and the integration suite exercises the races the brief implies (last unit, last redemption, pay vs expiry at the deadline, approve vs reject, job vs sweeper) against real Postgres and Redis.

The one thing the assessment reviewer will flag before reading a line of code is that the brief's written deliverables do not exist yet: no architecture diagram, no technical decisions and assumptions document, no known limitations, no production readiness notes, no AI usage summary, and the README has commands but no "how to log in and walk the flow" setup. The code level findings are all Minor or Nit: the confirmation and refund emails pick the recipient from different places, the outbox stuck check uses the app clock while everything else uses the database clock, order placement has no idempotency key, a guest quote lets anyone who knows an email enumerate that customer's coupons, and the coupon row lock serialises every checkout that uses the same unlimited coupon.

## Major

### 🟠 The brief's written deliverables (8.2 to 8.7) are not in the repository, `README.md:1`, `docs/README.md:24`
**Status**: skipped (the project owner writes the deliverable docs themselves); only the stale `<TBD>` lines in `docs/README.md` were corrected
**Problem**: The brief asks for setup instructions including initial data (8.2), a high level production architecture diagram with what is implemented, simulated and still needed (8.3), key decisions, business assumptions and known limitations (8.4), production readiness steps (8.6) and an AI usage summary with examples (8.7). The root `README.md` is a command table plus the lint rules; `docs/README.md` still says `<TBD>` for the infrastructure setup and for `architecture.md`. `docs/initial-decisions.md` is a planning document written before the code (its own header says "Status: initial") and the decisions that moved during the build live only in the spec logs. The many assumptions the specs settled (one payment status field, `expired` coupons became `expires_at`, anyone who knows an email can place an order for that customer, refunds need a login, refunded goods return to stock, refund failure is hidden from the customer, email only checkout reveals unknown emails, simulation buttons always shown) are only discoverable inside `ai-tasks/`.
**Why it matters**: The assessment is judged on the explanation as much as the code ("Your ability to identify limitations, prioritise work and explain your decisions is also an important part of this assessment"). Without these documents the reviewer cannot see the production architecture, cannot find the seed accounts (`seed-customer-gb@example.com`, `seed-admin@example.com`, Mailpit on :8025, `AUTH_LOG_MAGIC_LINKS`) without reading `docs/initial-decisions.md`, and cannot tell a deliberate assumption from an omission.
**Suggested fix**: Write the documents the spec plan already lists ("Then docs: README, architecture diagram, decisions, AI usage"): a README walkthrough (compose, migrate, seed, dev, where the login link appears, the two seed customers and the admin, how to simulate pay, expiry, refund and email failure), `docs/architecture.md` with a diagram (api instances behind a load balancer, worker instances split by `WORKER_QUEUES`, Postgres, Redis, SMTP, what is mocked), a decisions and assumptions page that lifts the ASSUMED sections of the decision logs into one list with the known limitations, a production readiness page (real provider with a payment in progress state instead of the long row lock, webhook into `handleResult`, OpenTelemetry and metrics, DLQ alerts, secrets, TLS, migrations in a release step, the fail open rate limiter), and the AI usage summary. Refresh or retire `docs/initial-decisions.md` where the build diverged.

## Minor

### 🟡 Confirmation and refund emails pick the recipient from different places, `packages/server-core/src/modules/payments/payments.service.ts:190`, `packages/server-core/src/modules/refunds/refund-processing.service.ts:112`, `packages/server-core/src/modules/refunds/refunds.service.ts:206`
**Status**: fixed (all three emails go to the address on the order, `OrderLifecycleService.findEmail`; never skipped; spec 6 D-19)
**Problem**: The order confirmation goes to `paid.order.email`, the email snapshotted on the order at placement (`orders.service.ts:149`). The refund completed and refund rejected emails go to `customer.email`, the customer's current address, and are silently skipped when the customer row is gone (`if (customer)`). An admin who fixes a mistyped customer email (spec 7 AC-7) while an order is pending will see the confirmation for that order still go to the old address, while the later refund emails go to the new one.
**Why it matters**: Two rules for "where do we email this customer" in one module family is the kind of inconsistency that becomes a support ticket, and the silent skip means a refund can complete with no customer notification and no audit trace of why.
**Suggested fix**: Pick one rule and apply it to all three emails. The customer's current email is the better one for a refund (the order's email is a receipt detail), and either the confirmation should use the current email too or the decision log should state why the snapshot wins. Log or audit the skipped email when the customer is missing instead of dropping it.

### 🟡 The outbox stuck check is the only clock read from the app, `packages/server-core/src/modules/notifications/outbox.repository.ts:91`
**Status**: fixed (cutoff computed in SQL with the database clock; test with a skewed process clock; spec 2 D-20)
**Problem**: `requeueStuck` computes the cutoff with `new Date(Date.now() - olderThanMs)` and compares it with `queued_at`, which is written with `now()` by Postgres. Every other deadline in the system (`expires_at`, login tokens, sessions, idempotency leases, refund `processing_started_at`) is both set and judged on the database clock, which the decision logs call out as deliberate.
**Why it matters**: A worker whose clock runs a few minutes ahead requeues rows that were queued moments ago, so an email in flight can be sent twice (the `markSent` path tolerates it, but the duplicate still reaches the customer); a worker running behind leaves stuck rows unrecovered for longer than the documented 5 minutes.
**Suggested fix**: Use `now() - make_interval(secs => ...)` in the `WHERE`, as `findStuck` in the refunds repository already does.

### 🟡 Order placement is not idempotent, `packages/server-core/src/modules/orders/orders.controller.ts:87`, `apps/web/src/pages/checkout/api/place-order-mutation.ts`
**Status**: fixed (`Idempotency-Key` required on `POST /orders` through `IdempotencyService`, the web sends one per attempt; spec 4 D-19)
**Problem**: `POST /api/orders` takes no `Idempotency-Key`. Pay and refund request do. A `Place order` whose response is lost (network drop after the server committed) leaves the browser on checkout with an error; the natural retry creates a second pending order, which reserves the stock twice, holds a second coupon redemption, and ten minutes later counts a second abandoned order against the customer.
**Why it matters**: The brief lists concurrent customers and temporary failures as design inputs, and this is the one money moving write without a retry guard. The disabled button only covers a double click, not a dropped response.
**Suggested fix**: Reuse `IdempotencyService.execute` with endpoint `orders.place` and the customer ID (or the fingerprint) as the resource, and send a key from `usePlaceOrder` the way `usePayOrder` does, keeping it only on `NETWORK_ERROR`. Log the decision if it is left out on purpose.

### 🟡 A guest quote lets anyone who knows an email enumerate that customer's coupons, `packages/server-core/src/modules/orders/orders.service.ts:78`, `packages/server-core/src/modules/orders/domain/checkout-limits.ts:17`
**Status**: fixed (a guest gets `COUPON_UNKNOWN` for a code that is not assigned; spec 4 D-20)
**Problem**: The lookup endpoint is careful to return only country and currency ("never their name, ID or coupons", spec 4 AC-4), but `POST /orders/quote` with an email and a `couponCode` answers `COUPON_NOT_ASSIGNED` versus a priced discount, so a stranger can test codes against a customer at 60 quotes a minute per IP. Placing an order for someone else by email is a documented assumption; learning their coupon holdings is not.
**Why it matters**: Coupon codes assigned to a customer (a 50% single use code, say) are a small asset, and the guest can then also spend that redemption by placing an order for that customer, which the customer cannot pay but which holds the redemption for ten minutes.
**Suggested fix**: Either refuse coupons on guest quotes and orders (a coupon needs a session, the brief's "eligible discount coupon" is still satisfied for logged in customers), or answer the same generic refusal code for "not assigned" and "unknown" to a guest, and note the choice in the decisions document.

### 🟡 Every checkout with the same coupon serialises on the coupon row, `packages/server-core/src/modules/coupons/coupons.repository.ts:47`, `packages/server-core/src/modules/orders/orders.service.ts:269`
**Status**: fixed (the coupon row is locked only when `maxRedemptions` is set; spec 4 D-21)
**Problem**: `place` takes `FOR UPDATE` on the coupon row and holds it through stock reservation, order and line inserts, the audit row and the commit. For a coupon with `maxRedemptions: null` (the seeded `WELCOME10`, the common case) the lock buys nothing: there is no count to protect.
**Why it matters**: A promotional code sent to every customer turns checkout into a single file queue under load, which is the opposite of what the row locks on products were designed for (they only serialise carts that share a product).
**Suggested fix**: Lock the coupon row only when `maxRedemptions` is set (read the coupon first, then re-read `FOR UPDATE` when a count matters), or replace the count with a guarded `UPDATE coupons SET redeemed = redeemed + 1 WHERE redeemed < max_redemptions` the way stock is reserved.

### 🟡 Pay's rate limit is charged before the idempotent replay, `packages/server-core/src/modules/payments/payments.service.ts:84`
**Status**: fixed (the limit is charged inside the idempotent work, so a replay costs no token; spec 5 D-18)
**Problem**: `limiter.consume('pay-order')` runs before `idempotency.execute`, so a replay of a stored response (the client retrying after a dropped answer, or a duplicate in flight) costs one of the 10 tokens per order per minute.
**Why it matters**: The retry path exists for flaky networks; a flaky network produces several retries, and the tenth answers 429 for a request that would have cost the server nothing. Low impact at this scale, but it works against the idempotency design.
**Suggested fix**: Look the key up first and skip the limit for a replay, or count the limit inside the work callback.

### 🟡 The CSRF guard trusts any request that has no `Origin` header, `packages/server-core/src/modules/security/origin.guard.ts:22`
**Status**: fixed (a cookie request with no `Origin` needs `Sec-Fetch-Site: same-origin|none` or an allowed `Referer`; spec 2 D-21)
**Problem**: `OriginGuard` lets a state changing request through when `Origin` is absent. The cookie is `SameSite=Lax`, which is the real defence here, so this is a defence in depth gap rather than a hole: it means the Origin check adds nothing against a client that can omit the header, and some older browsers and privacy extensions strip `Origin` on same site navigations.
**Why it matters**: A reviewer reading "SameSite cookies + Origin check for CSRF" in the decisions will expect the second layer to hold on its own.
**Suggested fix**: Also accept a matching `Referer` or `Sec-Fetch-Site: same-origin`/`none`, and refuse a state changing request with a session cookie that carries none of the three; keep the pass through for requests without a cookie (curl, server to server).

### 🟡 "My orders" is capped at 50 with no way to see the rest, `packages/server-core/src/modules/orders/orders.service.ts:42`, `orders.service.ts:222`
**Status**: fixed (`page` on the three customer lists and Show older / Show newer buttons; spec 4 D-22)
**Problem**: `listMine` returns the newest 50 and `hasMore`, but there is no `page` or cursor parameter, and the web page can only tell the customer older orders exist. "My payments" and "My refund requests" have the same cap. Spec 4 D-16 logs the cap but not how a customer would reach order 51.
**Why it matters**: Brief 7.5 ("View a list of previously created orders") is met for a demo account and not for a long lived one, and the admin lists already have the paging machinery (`page`, `pageSize`, ID tie break) that could be reused.
**Suggested fix**: Add `page` (or a `before` cursor on `created_at, id`) to the three customer list endpoints and a "Show older" control, reusing the shared paging schema.

### 🟡 The refunds and refund sweeper queues are missing from the `WORKER_QUEUES` documentation, `.env.example:23`
**Status**: fixed (`.env.example` lists every consumer queue)
**Problem**: The comment above `WORKER_QUEUES` lists `email, outbox-relay, order-expiry, expiry-sweeper`; `refunds` and `refund-sweeper` were added in spec 6 and are what `CONSUMER_QUEUES` validates against. An operator who splits workers by that comment leaves refunds unprocessed.
**Why it matters**: `WORKER_QUEUES` is the one knob the production notes will point at for scaling different workloads independently (brief section 5), so its documentation has to be complete.
**Suggested fix**: List every consumer queue, or point at `CONSUMER_QUEUES` in `packages/shared`.

### 🟡 Checkout updates state during render, `apps/web/src/pages/checkout/ui/checkout-page.tsx:73`
**Status**: fixed (the drop is applied once per new quote error, no loop possible)
**Problem**: When the quote fails with a coupon code, the component calls `setCouponError` and `setCouponCode` in the render body. React permits a same component `setState` during render, but it re-renders synchronously, is easy to turn into a loop when the error persists, and `react-hooks` lint rules flag the pattern for a reason.
**Why it matters**: A maintenance trap in the page that carries the money: the next person who touches the quote error handling can create an infinite render without a test catching it.
**Suggested fix**: Move the "drop the coupon when the quote refuses it" rule into the quote query's error handling (`useEffect` keyed on `quote.error`, or derive `couponCode` from the error instead of storing it).

### 🟡 Bull Board gives admins unaudited write access to every queue, `packages/server-core/src/modules/admin/queues-board.ts:27`, `packages/server-core/src/modules/admin/queues-board.controller.ts`
**Status**: fixed (Bull Board is read only, writes answer 405; spec 7 D-14)
**Problem**: Bull Board's UI can retry, promote, remove and clean jobs on all seven queues. Every other admin write in the system is audited with before and after values in the same transaction; these are not audited at all. The system tolerates them (a removed expiry job is caught by the sweeper, a promoted one is moved back to delayed, a removed refund job is re-added), which is a genuine strength, but a cleaned `email-dlq` loses the only visible trace of failed emails other than the outbox rows, silently.
**Why it matters**: Spec 7's constraint is "every admin write is audited". The decisions log mounts Bull Board behind the guard but does not note that its actions escape the audit rule.
**Suggested fix**: Mount Bull Board read only (`BullMQAdapter(queue, { readOnlyMode: true })`) and note in the decisions that queue surgery happens through the audited admin actions (Retry on failed emails, Simulate on refunds) or is a deliberate operator exception.

### 🟡 Order search by ID cannot use an index, `packages/server-core/src/modules/orders/orders.repository.ts:216`
**Status**: fixed (a full ID is an equality and the order number a range on the primary key; spec 7 D-15)
**Problem**: The admin order search runs `orders.id::text ILIKE 'abc%'` against a UUID column, which casts every row on every search and never uses the primary key.
**Why it matters**: The admin lists were given indexes in spec 7 D-13 so they "stay fast as data grows"; this predicate undoes that for the most common admin lookup (paste an order number).
**Suggested fix**: When the search is a full UUID, compare `id = $1`; when it is the 8 character order number, store it as a generated column (`left(id::text, 8)`) with an index, or search with `id::text LIKE` on a `text_pattern_ops` expression index.

## Nits

- ⚪ `packages/server-core/src/modules/{catalog,customers,orders,idempotency}/*.service.ts`, nine copies of the same "only inside a transaction" check (`if (!this.database.inTransaction) throw new Error(...)`); a `TransactionRunner.assertInTransaction(what)` would remove the duplication. **Status**: skipped (four sites, not nine, and a helper would only change their messages; no behaviour gain)
- ⚪ Six repositories repeat the same page + `count()` pair (`orders`, `refunds`, `payments`, `customers`, `catalog`, `coupons`, `outbox`); a small `paginate(query, where, order, page)` helper in the database module would make the admin lists uniform. **Status**: skipped (a refactor across seven repositories with no behaviour change; out of scope for a fix pass)
- ⚪ `packages/server-core/src/modules/admin/person.ts:9` duplicates `adminPersonSchema` from `packages/shared/src/admin.ts:47` as an interface plus mapper; derive `Person` from the shared schema. **Status**: fixed (`Person` is the shared `AdminPerson` type)
- ⚪ `packages/shared/src/audit.ts:66`, `refund.processing` is a state while every other action is a past event (`refund.approved`, `refund.failed`); `refund.processing_started` would read like its neighbours in the audit list. **Status**: skipped (audit rows are append only and existing rows keep `refund.processing`; renaming the action would split the history)
- ⚪ `packages/server-core/src/modules/orders/orders.schema.ts`, `orders.customer_id`, `refunds.order_id`, `payment_attempts.order_id` and `coupon_redemptions.order_id` have no foreign keys by design (module boundaries). Worth one sentence in the architecture notes, since a reviewer looking at the migrations will ask. **Status**: skipped (the schema already documents the plain ID columns; the one sentence belongs in the architecture notes the project owner writes)
- ⚪ `packages/server-core/src/modules/queue/queues.service.ts:39`, with Redis down, BullMQ's offline command queue keeps every timed out `add` in memory until Redis returns; under a long outage with steady checkout traffic that is unbounded growth. `enableOfflineQueue: false` on the producer connection makes the failure immediate and fits the "logged and the sweeper covers it" design. **Status**: skipped (`enableOfflineQueue: false` would also fail the worker's schedule registration while Redis is connecting; the 2 s add timeout already bounds each request, so only a long outage grows memory)
- ⚪ `apps/web/src/pages/order-detail/ui/pay-panel.tsx:28`, `pay.variables` is typed as the mutation variable but is read only while pending; a tiny `useState` for "which button is spinning" would be more direct than relying on TanStack's variables lifetime. **Status**: skipped (TanStack documents `variables` as the pending UI value and it behaves correctly; no gain)
- ⚪ `docs/initial-decisions.md:3`, the header still reads "Status: initial" and the file says "update it here when a decision changes"; several did during the build (coupon `expired` to `expires_at`, the refund window counted from `paid_at`, `FOR KEY SHARE` on the customer, the pay deadline check) and are recorded only in the spec decision logs. Either mark the file as the planning snapshot it is, or fold the changes in. **Status**: fixed (the header now says planning snapshot and points at the spec decision logs)

## Strengths

- The lock order is written in one place (`OrderLifecycleService` header, `packages/server-core/AGENTS.md`) and every flow follows it, including the later admin edits (customer `FOR UPDATE` taken by both sides, `FOR KEY SHARE` on placement so counters never block); the tests prove opposite carts, place vs edit, pay vs expiry, approve vs reject and job vs sweeper each end with one winner.
- Pay refuses an order past its deadline by the database clock and expires it inside its own transaction (`lockForPayment`), so "expired after 10 minutes" holds even if the worker is late, and the stored 409 is replayed for the same key. This is the correct reading of the brief's hardest rule.
- Idempotency is done properly: claim committed first, lease with a token so a lapsed request cannot overwrite the takeover, same key other body 422, in flight 409, 24 hour TTL purged by the sweeper, scoped per endpoint and resource, and failures free the key.
- Postgres is the record for everything Redis holds: delayed expiry jobs, refund jobs and outbox rows all have a sweeper that rebuilds the work from table state, and the worker re-registers the repeat schedules every 15 s so a Redis flush heals without a restart. Tested with a real flush.
- Money: integer minor units with BigInt for the product, discount before VAT per line with half up rounding, totals as sums of lines, CHECK constraints that make the identities hold at the database (`net = subtotal - discount`, `total = net + vat`, `subtotal = unit * qty`), snapshots never recalculated, refund amount = stored total, and the dashboard never sums currencies.
- Security hygiene: tokens and session IDs stored only as SHA-256, constant time token compare, the login link scrubbed from the outbox row once sent, audit metadata refuses secret shaped keys by construction, pino redaction plus an email scrubber on free text, the timeline built from a field whitelist with a strict zod object, templates rendered with raw HTML off and sanitised, every admin route proven 401/403 by a test that walks the live route table.
- The integration suite (776 tests) is scenario driven and reads like the business rules: the brief's reviewer can map "two parallel orders for the last unit" or "a worker crash mid refund" straight to a test title.
- The web app is consistent: one HTTP client, zod parsing of every response, token only colours (no literal colour found), server clock based countdown, `role="status"`/`role="alert"` on every async panel, and FSD enforced by Steiger in CI.

## Test coverage

`TESTS = configured` (Vitest unit, Supertest + Testcontainers integration, Testing Library component tests, one Playwright journey; all five CI checks plus e2e are green).

Covered well: pricing and VAT (unit), coupon rules (unit and integration), fingerprint, the full pay and expiry race matrix, idempotency edge cases for both pay and refund request, refund state machine and every guarded transition, job vs sweeper double runs, email pipeline retries, DLQ, stuck requeue and render once, template validation and sanitising, settings bounds and frozen vs live behaviour, admin list filters, sorting and paging, admin customer and stock edits under concurrency, admin route authorization for every route, seed idempotence, env validation, request IDs and redaction, Redis flush recovery of all three schedules.

Gaps worth closing (none blocking):
- No test that a dropped `POST /orders` response and a retry create one order (follows from the missing idempotency key above).
- No test for the outbox stuck requeue under clock skew (would have caught the app clock use).
- No test asserting which address the refund emails use after an admin email change, versus the confirmation email.
- No test that a guest cannot learn coupon assignment through the quote endpoint (currently they can; the test would document whichever rule is chosen).
- The Playwright journey covers the happy path only (spec asked for one to two tests); an expiry or refund journey in the browser would exercise the polling and the admin queue page end to end, which the component tests only fake.
- 375 px and keyboard use are `verify` criteria with no automated check; a Playwright viewport assertion on the admin and order pages would make the "no horizontal scroll" rule a regression test.
