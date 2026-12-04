# Review, HEAD (a776b86 feat: add full refunds with admin approval), 2026-12-04

**Reviewed by**: claude-opus-5-5 (author model not recorded, the decision log says "By: develop")
**Scope**: 92 files, branch vs main (merge base 0a9e261)
**Verdict**: Approve with nits

## Summary
This change adds full refunds end to end. It adds a `refunds` table with a partial unique index and status-tied checks, a pure state machine in `domain/`, a guarded update for every transition, customer request with idempotency, an admin queue with approve, reject and simulate, a worker job that reads the outcome from the row, a sweeper that re-queues stuck refunds, a `paid_at` column with a backfill, and the customer and admin pages. The backend is careful and well tested. Lock order (order row, then refund row, then products) and the guarded `paid` to `refunded` update make stock add back exactly once, and the integration suite proves the concurrency cases against real Postgres, Redis and Mailpit. `pnpm test` (589 tests), `pnpm typecheck` and `pnpm lint` (ESLint and Steiger) all pass. No blockers or majors. The remaining items are a recovery gap after a Redis flush, stale state on the order page when a refund completes, a misleading empty state in the queue, ambiguous button names in the admin table, and one missing concurrency test.

## Minor

### 🟡 The refund sweeper is not re-registered after Redis loses its data, `packages/server-core/src/modules/refunds/jobs/refund-sweeper.processor.ts:27`
**Status**: fixed (all three sweepers re-register on a 15 s timer in `WorkerRunner`, D-18; `queue-schedules.int.test.ts` flushes Redis under a running worker and a stuck refund ends refunded)
**Problem**: The `refund-sweeper` repeat schedule is created only once, by `setup()` when the worker starts (`queue/worker-runner.service.ts:89`). If Redis loses its data while the worker is running (a `FLUSHALL`, or a restore without AOF), the refund jobs and the sweeper's schedule are both gone. A refund in `processing` then stays stuck until a worker restarts. The `RefundJobScheduler` JSDoc (`refund-job.scheduler.ts:27`) says "if Redis loses the job ... the sweeper adds it again", which holds only while the schedule survives.
**Why it matters**: AC-5 holds for its stated example (a worker crash, where the restart re-registers the schedule). The focus case of a stuck refund after a Redis flush is not recovered on its own. The expiry and outbox sweepers already have the same gap, so this follows an existing pattern rather than adding a new one.
**Suggested fix**: Re-run `upsertJobScheduler` for every sweeper when the queue connection emits `ready` again, or on a plain interval timer in the worker runner. Either is idempotent because the scheduler ID is fixed. Alternatively, narrow the JSDoc claim and log this as a known limitation in the decisions file.

### 🟡 The order page keeps showing "Paid" after the refund completes, and the timeline polls forever after a rejection, `apps/web/src/entities/order/api/order-queries.ts:50`
**Status**: fixed (`RefundPanel` invalidates the order when the refund turns `refunded`; `refund_rejected` ends the timeline poll; web tests in `refunds.test.tsx` and `order-queries.test.ts`)
**Problem**: The order detail query polls only while the order is `pending`, and nothing invalidates `orderKeys.detail` when the refund query (`refund-panel.tsx:68`, polling every 5 s) sees `refunded`. The payment card therefore keeps the "paid" branch (`payment-status.tsx`) next to a "Refunded" refund badge until a reload or a window focus. The "This order was refunded" line never appears live. Separately, the timeline stops polling only on `confirmation_email_sent`, `expired` or `refunded` (`order-queries.ts:77`). After a rejection the last entry is `refund_rejected`, so the timeline is fetched every 4 s for as long as the page stays open.
**Why it matters**: The customer sees contradictory status on the one page the spec says they watch. The open-ended polling also adds needless load.
**Suggested fix**: When the refund query's status turns `refunded`, invalidate the order detail (for example in an effect in `RefundPanel`, or with a `select` or `onSuccess` hook in the page). Add `refund_rejected` to the timeline's terminal kinds, or make the stop condition depend on the refund status. Add a web test that moves a refund from `processing` to `refunded` and expects the order status line to change.

### 🟡 The queue says "Nothing waiting" when the current page is past the end, `apps/web/src/pages/admin-refunds/ui/admin-refunds-page.tsx:105`
**Status**: fixed (empty state only when `total === 0`, a past-the-end page shows a message and the nav, Previous clamps to the last page; web tests)
**Problem**: The empty state is chosen by `data.refunds.length === 0`, not by `data.total === 0`. Take an admin on page 2 of Open who rejects the last row on that page (rejected leaves the open filter), or who opens `?page=99`. They see "There are no open refund requests" while `total > 0`, and the pagination nav with Previous is not rendered.
**Why it matters**: An admin can believe the queue is empty when requests are still waiting.
**Suggested fix**: Show the empty state only when `total === 0`. When the page is past the end, render the nav, or clamp the page to `pages` and replace the URL.

### 🟡 Approve and Reject buttons have the same accessible name on every row, `apps/web/src/pages/admin-refunds/ui/refund-actions.tsx:24`
**Status**: fixed (`aria-label` names the order on Approve and Reject; web test checks four unique names)
**Problem**: Each row renders "Approve" and "Reject" with no row context. The Simulate buttons get context from a group `aria-label`, but these two do not. A screen reader user who lists buttons hears a run of identical "Approve" entries.
**Why it matters**: The root `AGENTS.md` asks for labelled controls (WCAG AA). For money-moving actions, an unambiguous name matters.
**Suggested fix**: Add an `aria-label` such as "Approve the refund for order 3F2A9C1B" (the `RejectRefundDialog` trigger already receives `label`), or wrap the pair in a `role="group"` with the order reference as its name, as the Simulate pair does.

### 🟡 No test runs approve and reject at the same time, `packages/server-core/src/integration/refunds.int.test.ts:619`
**Status**: fixed (`refunds.int.test.ts` fires approve and reject together three times: one 200, one 409, one decision audit row, matching email)
**Problem**: Concurrent simulate clicks are proven (`:650`), and three parallel `process` calls are proven (`:833`). Approve and reject are tested only one after the other ("guards every transition"). The task focus names concurrent approve and reject explicitly.
**Why it matters**: The guard is the shared `guarded()` update, so the code is very likely correct. The race between two admins deciding opposite things is still the case most worth pinning down, because a winning reject sends an email.
**Suggested fix**: Fire `approve` and `reject` in parallel with `Promise.all`. Expect one 200 and one 409 `REFUND_INVALID_TRANSITION`, one decision audit row, and at most one `refund_rejected` outbox row that matches the winner.

## Nits
- ⚪ `packages/server-core/src/modules/refunds/domain/refund-request.ts:33`: the JSDoc and D-5 say the checks run in the order not paid, then already exists, then window. The code checks already exists (or `refunded`) first. The outcome is the same, so align the wording. **Status**: fixed (JSDoc and D-5 now name the real order)
- ⚪ `packages/server-core/src/modules/refunds/refunds.controller.ts:44`: this repeats the UUID regex that `orders/order-access.ts` already has as `isUuid`. Consider a shared helper in `database` or `errors`. **Status**: skipped (no neutral home for a shared helper without touching `orders`, `database` and `errors`; not worth a cross-module change)
- ⚪ `apps/web/src/entities/refund/api/refund-queries.ts:10`: the comment says `MOVING_REFETCH_MS` covers "the order page and the queue", but the queue uses a literal `3000` (`:58`). Name that constant too. **Status**: fixed (`QUEUE_PROCESSING_REFETCH_MS` named)
- ⚪ `apps/web/src/pages/admin-refunds/ui/refunds-table.tsx:19` and `refund-actions.tsx:76`: a failed refund shows its failure reason twice in the same row. **Status**: fixed (the action note no longer repeats the reason)
- ⚪ `apps/web/src/pages/order-detail/ui/refund-panel.tsx:42` and `payment-status.tsx`: customer copy says "the items were put back into stock". That is internal stock handling, not something the customer needs. **Status**: fixed (stock wording removed from both customer texts)
- ⚪ `apps/web/src/pages/order-detail/ui/refund-panel.tsx:117`: "Request a refund" is offered on a paid order past the window, and only the 409 tells the customer. The order contract has no `paidAt`, so this is acceptable. The server stays authoritative. **Status**: skipped (the review calls it acceptable: the order contract has no `paidAt` and the server stays authoritative)
- ⚪ `packages/server-core/src/integration/refunds.int.test.ts:1046`: the backfill test covers only the succeeded-attempt branch, not the `coalesce(..., updated_at)` fallback for a paid order with no succeeded attempt. **Status**: fixed (test for the `updated_at` fallback)
- ⚪ `packages/server-core/src/modules/refunds/refunds.service.ts:79`: `refundWindowDays` comes through the 5 s settings cache. With several api instances, "the current value at the moment of the request" can be up to 5 s stale. This is the project's settings convention, so it is only worth one line in D-9. **Status**: fixed (one line in D-9)

## Strengths
- The state machine is pure and unit tested (`refund-state.ts`). Every transition is one `UPDATE ... WHERE status IN (allowedSources(to)) RETURNING`, backed by database checks that tie each column to its status. An illegal jump or a `processing` row without an outcome is impossible even with a direct insert, and tests prove it.
- Processing locks the order row, then the refund row, then the products. It re-checks `processing` under the lock and goes through a guarded `paid` to `refunded`. Stock add back is exactly once, proven with three parallel `process` calls, with a job and the sweeper, and with a provider throw that rolls back and is recovered by the sweeper.
- The job ID `refund-<id>-<attempt>` together with `removeOnComplete` and `removeOnFail` is well reasoned. A retry is a new job, a duplicate add of the same attempt is a no-op while the job exists (tested with a held lock), and a removed job never blocks the sweeper's re-add. The outcome is read from the row, also tested.
- Customer and admin views are separated by type (`CUSTOMER_REFUND_STATUSES`, `customerStatusOf`). Tests check the exact key set the customer receives and that no failure text reaches the timeline.
- Idempotency mirrors pay completely: in-flight 409, lease takeover, refusals not stored, 24 h expiry, scoping per order. The order row lock makes two different keys yield exactly one 201.

## Test coverage
Every contract AC is proven by a test except AC-8, which is a `verify` AC.
- **AC-1**: integration tests cover the window at the moment of the request, the window from payment, 404, 401, 403, the three 409 reasons and the full idempotency set.
- **AC-2**: an API test, plus web tests for the order page, My refunds and the My orders badge.
- **AC-3**: list, filter, page, approve, and reject with a required reason, the order staying paid and a Mailpit email; web tests cover the queue.
- **AC-4**: success (order `refunded`, stock back, coupon stays `consumed` and the coupon is exhausted on a new quote, one email), failure (no email, customer sees `processing`), and retry over three attempts.
- **AC-5**: the sweeper with outcome success, outcome failure and a provider throw.
- **AC-6**: counters through request, rejection and completion.
- **AC-7**: exact audit rows with actor type and ID.
- **AC-8**: web tests cover the list states. The 375 px layout needs `/check verify`.

Gaps:
- No parallel approve/reject test.
- No web test for the order page moving live from `processing` to `refunded` (the stale order status above).
- No test for the backfill's `updated_at` fallback.
- Nothing exercises the sweeper's repeat registration, which is the same as the existing sweepers.

The Playwright journey was not extended (D-17, allowed by the spec).
