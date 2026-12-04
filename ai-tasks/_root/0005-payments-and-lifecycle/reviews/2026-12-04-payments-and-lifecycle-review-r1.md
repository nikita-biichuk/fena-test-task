# Review, HEAD (4c460b9) vs main, 2026-12-04

**Reviewed by**: Claude Opus 5.5 (author: /develop, model not recorded)
**Scope**: 126 files, branch vs base (merge base 3cc4a0a)
**Verdict**: Approve with nits

## Summary

The change adds simulated payments behind a `PaymentProvider` seam with one `handleResult` path, a Postgres idempotency store (claim committed first, response stored in the payment transaction under a lease token), the delayed `order-expiry` job plus a 60 s sweeper, exactly-once stock, coupon and counter release, the confirmation outbox row, a whitelisted audit timeline, reorder through checkout, My payments, and one Playwright journey with its own database, Redis db and ports. The concurrency design is correct: pay takes `FOR UPDATE` on the order row and keeps it through the provider call, both status changes are guarded updates on `pending`, and the lock order (order, products ascending, redemption, customer) cannot form a cycle with `place` or with each other. Every AC is covered by a test. `pnpm test` (55 files, 494 tests), `format:check`, `lint`, `typecheck` and `pnpm e2e` all pass locally, and after the e2e run the dev `fena` database had no orders while `fena_e2e` had the journey's one. Nothing blocks the merge. The findings are about edges: an expiry job that fires early is dropped instead of re-delayed, pay is accepted past the deadline until the expiry lands, a lapsed idempotency lease is taken over even with a different body, and two concurrency branches are only proven by chance.

## Minor

### 🟡 An expiry job that fires early is dropped and the order waits for the sweeper, `packages/server-core/src/modules/orders/jobs/order-expiry.processor.ts:18`
**Status**: fixed (`expire` returns `not_due` with the database's remaining ms; the processor moves the job back to delayed with `moveToDelayed` and `DelayedError`; tested with a fake job and a real woken job)
**Problem**: `expire()` returns `skipped` for an order that is not due yet, the processor returns it as a normal result, and the job is removed (`removeOnComplete: true`). D-5 says the delay is taken from the database clock "so a wrong app clock cannot move the deadline". That only covers how the delay is computed. BullMQ records the job's timestamp with the producer's (api's) clock and promotes it on the worker's clock, so if the worker host runs more than 250 ms ahead of the database or the api, the job wakes early, does nothing, and is gone.
**Why it matters**: AC-5 asks for expiry at `expires_at`. In that case the order expires up to 60 s late, through the sweeper. The fallback is safe, but the timing promise is weaker than D-5 says, and the web page shows "We are closing this order" for that whole minute.
**Suggested fix**: in `expire`, tell "not due yet" apart from "already paid or expired" (for example a third result `not_due` carrying the database's remaining milliseconds). For `not_due`, have the processor move the job back to delayed with that remaining time (`job.moveToDelayed` plus `DelayedError`), or throw so the job is retried with backoff. Add a test that runs the processor on a not-yet-due order and checks the job is still pending.

### 🟡 Pay is accepted after the deadline until the expiry actually lands (D-2), `packages/server-core/src/modules/orders/order-lifecycle.service.ts:79`
**Status**: fixed (pay expires a due pending order inside its transaction by the database clock and answers 409 `ORDER_EXPIRED`; D-2 updated; tested both lock orders)
**Problem**: `lockForPayment` checks only the status, not `expires_at`. D-2 chose this on purpose. The result is that how long an order stays payable after its deadline depends on the worker: about 250 ms normally, up to 60 s when the job is lost, and with no limit while the worker is down. Over the API (or from a stale tab), an order the customer was told had run out can still be paid.
**Why it matters**: brief 7.2 makes the 10 minutes a business rule ("unpaid for 10 minutes ... must change to expired"), and the UI already treats zero as the end. D-2's reason (a deadline check "would remove the race") does not hold. A payment that takes the lock before the deadline still races the expiry exactly as AC-7 wants. Only payments that start after the deadline would be refused.
**Suggested fix**: optional, and it overturns D-2, so it is the owner's call. In `lockForPayment`, after taking the lock, refuse with `ORDER_EXPIRED` when `expires_at <= now()` (database clock), and optionally expire the order in the same transaction. The AC-7 held-charge test would then move the deadline into the past after the charge is held, not before the pay starts. If D-2 stays, write the unbounded window into the production notes.

### 🟡 A lapsed idempotency claim is taken over even with a different body, and the lease tests prove less than they appear to, `packages/server-core/src/modules/idempotency/idempotency.repository.ts:51`
**Status**: fixed (takeover of a lapsed claim needs the same `request_hash`, else 422; the lease test is split into 409, 422 and lease-lost rollback tests)
**Problem**: the claim's `setWhere` takes over any `in_progress` row whose lease ran out, whatever its `request_hash`. So the same key with a different body gets 422 only while the first request is alive. After 60 s the new body simply runs. The test for this path (`payments.int.test.ts:298-319`) seeds the stale claim with hash `'stale'`, so the "blocked" step can only ever give 422, yet it asserts `[409, 422]`. It never shows a 409 for a crashed claim with the same body, and its takeover step quietly relies on the different-body takeover. The lease-lost branch in `execute` (`idempotency.service.ts:92-94`, where `complete` returns false and the work rolls back) has no test at all, although D-4 relies on it ("a request that lost its lease rolls back").
**Why it matters**: AC-3 says the same key with a different body returns 422 and does not mention lease state. The lease-lost rollback is the only thing that keeps a stored response matching a committed payment when a request is slow, so it is safety logic in the money path with no test behind it.
**Suggested fix**: add `request_hash = excluded.request_hash` to the takeover condition for the lapsed-lease case (an expired 24 h key can still be taken over by any body). Split the test: seed the crashed claim with the real hash of `{ simulate: 'success' }`, assert exactly 409, then lapse the lease and assert 200. Add one test that holds a charge (`holdNextCharge`), moves `locked_until` into the past, lets a second request with the same key take over, releases the first, and asserts the first gets 409, the second 200, and exactly one attempt row exists.

### 🟡 The race test never shows that both outcomes happened, `packages/server-core/src/integration/payments.int.test.ts:460`
**Status**: fixed (replaced by deterministic tests: pay first with a held charge, expiry first with an open expiry transaction, plus a concurrent round check)
**Problem**: the 14-round test counts `outcomes.paid` and `outcomes.expired` but asserts only that they add up to 14. Pay goes through HTTP, guards, Redis and the claim before it takes the lock, while `expire` is one direct transaction, so nearly every round is really "expire, then pay". "Pay waits on expiry's uncommitted lock, then gets 409" may never run. The opposite direction is proven on purpose by the held-charge test above it.
**Why it matters**: AC-7 rests on both directions of the lock. One is proven every run, the other only by chance.
**Suggested fix**: add a held test for the other side. Open a transaction on the pool, run the guarded `update orders set payment_status = 'expired' ...` and keep it open, start a pay request, check that it has not answered after a few hundred ms, commit, and assert 409 `ORDER_EXPIRED` with no attempt row and the idempotency key freed. Or assert `outcomes.expired > 0`.

### 🟡 Databases seeded before this change send a confirmation without discount and VAT (D-9), `packages/shared/src/email.ts:66`
**Status**: fixed (migration `0005_upgrade_confirmation_template.sql` upgrades only a body that still equals the old default; tested; D-9 updated)
**Problem**: the new default `order_confirmation` body adds subtotal, discount and VAT, but templates are inserted only when missing. An environment seeded with the spec 2 default keeps `{{lines}}` and the total only. D-9 records this and says "the email still carries lines, total and currency".
**Why it matters**: AC-8 requires the email to show the discount and VAT. On any database seeded before this change, including a reviewer's existing dev setup, that AC fails until `pnpm db:reset`. The integration test passes only because it seeds a fresh database.
**Suggested fix**: add a custom migration (or a seed step) that updates the template only where `body_markdown` still equals the old default text exactly. Admin edits are left alone and untouched defaults pick up the new wording. Otherwise, write in the README and the spec that a reset is needed.

## Nits

- ⚪ `packages/server-core/src/modules/payments/payments.service.ts:44`: `logger` is declared and never used. **Status**: fixed
- ⚪ `packages/server-core/src/modules/idempotency/idempotency.service.ts:72`: `execute` says "call it outside any transaction" but does not check. Called inside one, the claim would not be committed first and the 409 path would break silently. Throw when `DatabaseService.inTransaction`, as `lockForPayment` does, before refunds (spec 6) reuse it. **Status**: fixed (throws inside a transaction, tested)
- ⚪ `packages/server-core/src/modules/idempotency/idempotency.service.ts:94`: the "claim was lost" 409 has no stable `code` of its own (`PAYMENT_ERROR_CODES`), so the web shows the generic message. A `REQUEST_IN_PROGRESS`-style code would let the client retry. **Status**: fixed (answers 409 `REQUEST_IN_PROGRESS`)
- ⚪ `apps/web/src/pages/order-detail/api/pay-order-mutation.ts:39`: a replayed response puts an old `order.serverTime` into the cache, so the countdown is wrong until the next poll (5 s). Invalidating the detail query alone, without `setQueryData`, would avoid it. **Status**: skipped (dropping `setQueryData` would show the pending state for a moment after every payment to fix a rare retry case; the 5 s poll corrects the countdown)
- ⚪ `apps/web/src/entities/order/api/order-queries.ts:73`: the timeline keeps polling every 4 s forever for a paid order whose email ended `failed`, for orders paid before `emailType` existed, and for every pending order (the detail query already polls). Stop once the order is paid and a few minutes have passed, or key the timeline poll off the order status. **Status**: skipped (the stop rule is a UX choice for one page and the poll is cheap)
- ⚪ `packages/server-core/src/modules/payments/domain/confirmation-email.ts:26`: with a coupon the default template renders "Discount: 20.00 (coupon X) GBP". Put the coupon after the currency or in its own variable. **Status**: skipped (needs a new default template wording, a third text for the migration to track)
- ⚪ `apps/web/src/pages/order-detail/ui/reorder-panel.tsx:30`: `cart.replace` silently discards whatever was already in the cart. The checkout notice could say so. **Status**: skipped (UI copy change, no behavior defect)
- ⚪ `packages/server-core/src/roots/api.module.ts:29`: loading `QueueModule` in the api also brings in `WorkerRunner`, which runs discovery at boot and logs "Worker consuming queues: none". Splitting the producer (`QueuesService`) from the runner would make "the api never consumes" structural, not a convention. **Status**: skipped (module refactor, out of scope for a fix round)
- ⚪ `packages/server-core/src/integration/payments.int.test.ts:580`: the comment says a different client IP of the same order is unaffected, but nothing tests it. **Status**: fixed (the comment now says the limit is per order; every request there already came from a different IP)
- ⚪ `packages/server-core/src/integration/payments.int.test.ts:100`: the worker test app runs the real `expiry-sweeper` (`WORKER_QUEUES=all`). A sweep that lands between `makeDue` and `lifecycle.expire(id, 'job')` would turn `expired` into `skipped`, or `trigger: job` into `sweeper`. The files finish in under a minute today, so the risk is small, but starting these workers without the sweeper queue would remove it. **Status**: fixed (the worker consumes only `email` and `outbox-relay`)
- ⚪ `tools/e2e/src/stack.mjs:114`: the journey runs on the Vite dev server, whose first-time dependency optimisation can force a page reload mid-test (a common cause of e2e flakiness). `vite build` plus `vite preview` would be deterministic. The run also shares the dev Mailpit inbox, which `tools/e2e/AGENTS.md` should mention. **Status**: skipped (`vite preview` means reworking the stack script; the shared dev Mailpit inbox is now noted in `tools/e2e/AGENTS.md`)
- ⚪ `tools/e2e/playwright.config.ts:41`: with `reuseExistingServer` locally, a stack left running is not reset, so the seed product's stock (25) drops by one each reused run. **Status**: fixed (a reused stack not being reset is documented in `tools/e2e/AGENTS.md`)
- ⚪ `vitest.config.ts:7`: `tools/lint-tests` is now listed by name, so a future `tools/*` Vitest project has to be added by hand. Excluding `tools/e2e` would keep the glob. **Status**: fixed (`tools/*` with `!tools/e2e`)
- ⚪ `docs/initial-decisions.md` (Customer flow, step 8) still says Reorder "creates a new order with the same items". Spec 5 replaced that with a cart refill through checkout. Leave it for `/sync`. **Status**: skipped (left for /sync, as the review says)

## Strengths

- The lock is real and is proven: pay holds `FOR UPDATE` across the provider call, `markExpired` is a guarded update that re-checks after the lock wait, and the held-charge test (`payments.int.test.ts:433`) shows the expiry blocked for 400 ms and then `skipped`, with stock, redemption and counters unchanged.
- The idempotency store is well built. One `INSERT ... ON CONFLICT DO UPDATE ... WHERE` claim is committed before any work. `complete` runs inside the payment transaction and is guarded by a lease token. `release` deletes only its own `in_progress` row, so a commit that succeeded and then threw cannot free a completed key. Errors are not stored. Tests cover missing or invalid keys, replay with the `Idempotent-Replayed` header, 422, 409 in flight, scope per order, the 24 h TTL, and a rollback that frees the key.
- Stock, redemption and both counters change only after the guarded update succeeds, in the same transaction (`settleReserved` is guarded on `reserved`, and counters use `col + 1`), so they happen exactly once even with the job, the sweeper and a retry all running.
- The timeline is built field by field from a whitelist into a `strictObject`. The integration test checks the raw JSON for IP, user agent, request ID, amounts, currency, email and token.
- The scheduler adds the job after commit, with a 2 s timeout and a sweeper fallback, so Redis being down never blocks or fails an order.
- The Playwright stack has its own database, Redis db 14 and ports, resets the data each run, and shuts down with SIGTERM. The run left nothing on 3100 or 5273 and did not touch the dev database.
- Access is right on every new route. Pay, timeline and reorder go through `findViewable`, which answers 404 for strangers, wrong tokens and admins, and My payments uses `CustomerGuard` plus a filter by customer. The rate limit counts only after the access check.

## Test coverage

| AC | Proven by |
|---|---|
| AC-1 | `payments.int.test.ts:124-193` (state, attempt, counter, coupon, outbox, audit order, a rollback that frees the key, 200 with every email failing) |
| AC-2 | `payments.int.test.ts:196-226`; web `payments.test.tsx:108` |
| AC-3 | `payments.int.test.ts:228-363` (the lease test is weak, see Minor) |
| AC-4 | `payments.int.test.ts:366-400` (409 paid and expired, partial unique index `23505`) |
| AC-5 | `order-lifecycle.int.test.ts:86-184` (release, counters, audit, no email, idempotency, job ID and delay, a real worker expiring through the delayed job) |
| AC-6 | `order-lifecycle.int.test.ts:187-239` (`expireOverdue` on a removed job, 60 s scheduler registered, key purge) |
| AC-7 | `payments.int.test.ts:432-501` (pay-first held deterministically, expiry-first only by chance) |
| AC-8 | `payments.int.test.ts:504-564` (Mailpit content, failure rate 1 then 0 ends `sent`), fresh database only |
| AC-9 | verify; web `payments.test.tsx:196` |
| AC-10 | `order-lifecycle.int.test.ts:364-491`, `domain/reorder.test.ts`, web `payments.test.tsx:305-412` |
| AC-11 | verify; web `payments.test.tsx:229-263` |
| AC-12 | `order-lifecycle.int.test.ts:242-361`, `domain/timeline.test.ts` |
| AC-13 | `payments.int.test.ts:599-637`, web `payments.test.tsx:414-475` |
| AC-14 | `payments.int.test.ts:567-597` |
| AC-15 | `tools/e2e/tests/checkout-journey.e2e.ts`, passed locally in 15 s (CI job not yet run on GitHub, per D-15) |

Untested new logic: the idempotency lease-lost rollback, expiry winning the lock while pay waits, and a not-yet-due job being dropped (covered only by the sweeper).
