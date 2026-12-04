# Review, feat admin panel (HEAD vs main), 2026-12-04

**Reviewed by**: claude-opus-5-5 (author on another model, per /check)
**Scope**: 158 files, branch vs base (`main`, merge base `f1444db`)
**Verdict**: Changes requested

## Summary
The change adds the spec 7 admin area: a thin `admin` module of controllers behind `AdminGuard` over module service methods, server side lists with enum mapped sorts and batched lookups, the dashboard, settings and template editing, customer, product and coupon editing, Bull Board behind the guard, and the matching web pages. Quality is high. `pnpm test` (73 files, 772 tests), `typecheck`, `lint` (ESLint and Steiger) and `pnpm e2e` all pass locally. The concurrency design (customer `FOR UPDATE` against `FOR KEY SHARE` in placement, product edit under `lockByIds`) holds up under analysis and has tests that hold real locks open. One contract gap: the failed email retry, now an admin write, is audited without before and after values. The rest are small edge cases, test gaps and scale notes.

## Major
### 🟠 Failed email retry is audited without before and after values, `packages/server-core/src/modules/notifications/outbox.service.ts:93`
**Status**: fixed (the retry locks the row, then audits `changes` for `status` and `attempts`; integration test checks both)
**Problem**: `OutboxService.retry` is now the admin write behind `POST /api/admin/emails/:id/retry`. It changes `status` (`failed` to `pending`), `attempts` (n to 0) and `failedAt` (a time to null), but its `notification.email_retried` audit row has no `metadata.changes`. Every other admin write in this change records `changes`.
**Why it matters**: The spec constraint says "Every admin write is audited in the same transaction, with the admin as actor and before and after values where something changed", and root `AGENTS.md` repeats it for admin writes. The audit log page (AC-10) shows nothing about what the retry changed, such as how many attempts had failed before.
**Suggested fix**: Read the row's status and attempts before the guarded update (or return them from it), and record `changes: { status: { from: 'failed', to: 'pending' }, attempts: { from: n, to: 0 } }`. Extend the AC-4 integration test so it checks the `email_retried` row's `changes`.

## Minor
### 🟡 `CUSTOMER_CHANGED` is not asserted by any test, and checkout shows it only as a generic error, `packages/server-core/src/modules/orders/orders.service.ts:127`
**Status**: fixed (lock tests assert 409 and the code; checkout refetches the session and quotes on that code; web test)
**Problem**: The new 409 path in `OrdersService.place` is reached by the lock test (`admin-catalog.int.test.ts:293`) and the interleaving test (`:334`). Neither checks the status or the `CUSTOMER_CHANGED` code. They only check that no wrong pending order exists, which a different failure would also satisfy. Nothing in `apps/web` handles the code. The checkout page falls back to `checkoutErrorMessage`, and a logged in shopper's cached session still shows the old region until a refetch.
**Why it matters**: This changes behaviour on the main checkout path. A regression to a 500, or to a silent success with the stale region, would only be caught indirectly.
**Suggested fix**: In the held lock test, assert that the placement answers 409 with `code: 'CUSTOMER_CHANGED'`. In the checkout page, treat the code like `QUOTE_CHANGED`: invalidate the session or shopper query and the quote, so the customer sees the new region's prices.

### 🟡 The product edit dialog cannot save any change to an oversold product, `apps/web/src/pages/admin-products/ui/edit-product-dialog.tsx:101`
**Status**: fixed (stock is validated and sent only when its text changed; component test with `inStock: -2`)
**Problem**: The stock field starts at `product.inStock`, which is negative for a product sold past zero with `allowSellingWhenOutOfStock` (`reserveStock` allows it, and the list's "out" filter is `inStock <= 0`). The form checks `stockNumber < 0` even when the stock was not touched, so changing only the name or a price fails with "Enter a whole number from 0 to 10,000,000".
**Why it matters**: To fix a typo the admin is forced to also overwrite the stock with an absolute number, an unrelated and audited change.
**Suggested fix**: Validate the stock only when its text differs from the loaded value, and leave `inStock` out of the patch otherwise. Add a component test with `inStock: -2` that edits only the name.

### 🟡 New admin queries filter and sort on columns with no index, `packages/server-core/src/modules/orders/orders.repository.ts:203`
**Status**: fixed (migration `0007_admin_list_indexes` with the four indexes; D-13)
**Problem**: The orders list (default sort `created_at`), the dashboard windows (`orders.created_at`, `orders.paid_at`, `refunds.completed_at` with `status = 'refunded'`) and the unfiltered audit list (`order by occurred_at desc, id desc`) have no supporting index. The existing indexes all lead with another column (`orders_customer_created_idx`, `audit_logs_category_idx` and so on). Every list also runs a full `count(*)` per page. No migration comes with the change, and no decision explains why.
**Why it matters**: Each dashboard load and each first list page is a sequential scan plus a sort. That is fine at seed scale, but the spec's rationale for server side paging is "lists stay fast as data grows".
**Suggested fix**: Add a migration with `orders (created_at, id)`, `orders (paid_at) where paid_at is not null`, `refunds (completed_at) where status = 'refunded'` and `audit_logs (occurred_at, id)`. Or log a decision that scale is out of scope.

### 🟡 The coupon detail lists every assigned customer, with no limit, `packages/server-core/src/modules/coupons/coupons.repository.ts:231`
**Status**: fixed (newest 100 holders, `COUPON_DETAIL_CUSTOMER_LIMIT`, the heading shows `assignedCount`; integration test with 105 holders)
**Problem**: Redemptions are capped at `COUPON_DETAIL_REDEMPTION_LIMIT` (100), but `listAssigned` returns every holder. `AdminCouponsService.toDetail` then loads all of them with `findManyByIds`, and the page renders all of them.
**Why it matters**: A coupon assigned to many customers makes one unbounded query, one very large `IN (...)` lookup and a very large response.
**Suggested fix**: Cap it like redemptions (newest N plus `assignedCount`, which is already computed), or page it.

## Nits
- ⚪ `packages/server-core/src/modules/orders/orders.service.ts:149`, the order snapshots `customer.email` read before the transaction, although `current` (re-read under the lock) is at hand. An admin email change in the race window puts the old address on the order. Use `current.email`. **Status**: fixed (uses `current.email`)
- ⚪ `packages/server-core/src/modules/admin/queues-board.controller.ts:22`, `request.url` is rewritten before Bull Board runs and stays rewritten if Bull Board calls `next()`. A path such as `/api/admin/queues/api/<route>` can then match an API route registered after this one. The admin guard has already run, so there is no privilege gain, but restore the original URL before calling `next`. **Status**: fixed (the URL is restored before `next`)
- ⚪ `packages/server-core/src/modules/admin/admin-coupons.service.ts:61`, assign resolves up to 50 emails with 50 parallel `findByEmail` queries. One `findManyByEmails` (`IN`) query would do. **Status**: fixed (`CustomersService.findManyByEmails`, one `IN` query)
- ⚪ `apps/web/src/pages/admin-settings/api/templates-api.ts:14`, `TemplateText` redefines the shared `TemplatePreviewRequest` type. Contracts are defined once in `packages/shared`. **Status**: fixed (uses the shared `TemplatePreviewRequest`)
- ⚪ `packages/shared/src/admin-shop.ts:261`, a coupon can be created with an `expiresAt` in the past, which makes it expired from the start. Refuse it, or say on the form that it creates an expired coupon. **Status**: fixed (an `expiresAt` in the past is a 400 and a form error)

## Strengths
- `admin-access.int.test.ts` reads every admin route from the running app's controller metadata, then proves the guard is on each controller and that each route answers 401 to a visitor and 403 to a customer. This includes Bull Board's page, API, write routes and static assets. A new route cannot slip through.
- The dashboard test uses a worked data set that exercises every AC-1 edge: a refunded order counted as paid, a refund completed in the window for an order paid 40 days earlier, failed emails independent of the window, and currencies never summed. D-2's reading of "paid" (orders with `paid_at`, backed by the `orders_paid_at_check` constraint) is sound. Without it the refund rate could exceed 100%.
- The lock design is correct. `FOR KEY SHARE` is taken last in placement (products, then coupon, then customer). It is compatible with the payment and expiry counter updates (`NO KEY UPDATE`) and with concurrent placements by the same customer. The admin edit holds only the customer row, so no lock cycle exists. Both the customer and the product locks are proven with transactions held open in tests.
- Every list maps `sort` through a closed enum to a column. The only `sql.raw` takes a zod enum direction. `pageSize` is capped at 100, wildcards are escaped, and actor labels, pending flags, held units and coupon counts are batched per page, so there are no N+1 queries.
- The template preview reuses `renderEmail` (raw HTML off, values Markdown escaped, `sanitize-html` allowlist). A test proves the preview of the saved text equals the stored outbox row. Audit metadata is rendered as text, and a test proves it.

## Test coverage
Every AC marked `test` has integration coverage through Supertest against real Postgres, Redis and Mailpit, plus web component tests. AC-1: the worked dashboard data set. AC-2 and AC-3: filters, search with `%` and `_`, paging without overlap, sorts in both directions with a tie break, the order detail with its timeline. AC-4: the outbox list survives a Redis flush, and Retry ends `sent`. AC-5: every setting's bounds and edges, all or nothing, rollback, frozen against live (expiry and VAT through real orders, and the worker picking up `emailFailureRate`). AC-6: undeclared and missing required variables per type, preview equals send, sanitising, reset. AC-7 to AC-9: edits, audit before and after, rollback when the audit write fails, the 409 lock, lock interleavings. AC-10: filters and the metadata view. AC-11: Bull Board guard, including static files. AC-12 (`verify`): the guard part is tested. 375px and keyboard use are left to `/check verify`; the web tests check the nav class and the scroll container. Gaps: the `CUSTOMER_CHANGED` code is never asserted, the retry audit's content is not checked, and there is no component test for editing an oversold product. `pnpm e2e` passes with the changed checkout path.
