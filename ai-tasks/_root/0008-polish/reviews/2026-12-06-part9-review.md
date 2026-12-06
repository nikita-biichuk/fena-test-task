# Review, feat/polish (part 9: accounts), 2026-12-06

**Reviewed by**: Opus 5.5 (author on Sonnet, per the autopilot workflow)
**Scope**: 142 files, branch vs main (commits 28b97f4 and 7cbd12d after ae53efb)
**Verdict**: Changes requested

## Summary
Adds customer status (active, suspended, deleted), admin suspend, unsuspend and delete, the customer's own Settings, Overview and self deletion, the header currency switch and the account area. The backend is careful: suspension and deletion run in one transaction with session revocation, the lock order (orders, then the customer) matches every existing flow and cannot deadlock with place, pay, expiry or refunds, and the suspended login answer is identical to an active and an unknown one (status, body, headers, rate limit buckets, the 400 ms floor, and both mail paths go through the outbox). The one real defect is in the web: the Settings form keeps a stale draft after the header currency switch (which is on the same screen), offering to revert the change. The rest are minors: a session can still be opened for an account suspended or deleted at that instant, a few places where personal data or a deleted account survive the anonymisation, and untested concurrency claims.

Checked and fine, so not raised: the 30 s session cache in `SessionClientResolver` only picks the rate limit bucket; `CustomerGuard` reads the session row from Postgres on every request, so a revoked session is refused at once. Every new admin route is in `admin/` behind `AdminGuard`. The 409 body carries `pendingOrderId` through the existing `extensions` path of the problem filter. The placeholder email passes the lower case check and is unique. Overview numbers are per currency and never summed. AC-9 holds on Overview, Settings, the dialogs and the admin rows.

## Major

### 🟠 The Settings form keeps a stale draft after the header currency switch and offers to undo it, `apps/web/src/pages/account/settings/ui/profile-form.tsx:23`
**Status**: fixed. `ProfileForm` now keeps only what the customer touched on top of the saved profile (`draftWith`, `mergeEdits`), so a header switch or a refetch shows in the untouched fields and Save sends no stale currency (D-176). Tests in `currency-switch.test.tsx`.
**Problem**: `draft` is initialised once from `profile` (`useState(() => draftOf(profile))`) and never follows it. The header `CurrencySwitch` is rendered on `/account/settings` too. After a switch from the header, `useUpdateAccount` writes the new profile into the cache, so `profile.orderCurrency` is EUR while `draft.orderCurrency` is still GBP: `changesOf` reports `{ orderCurrency: 'GBP' }`, the page says "You have unsaved changes", the Currency select shows Pounds while the header shows €, and Save (for example after editing the name) sends the old currency back and silently reverts the switch. The same happens whenever the profile query refetches with a value an admin changed. The e2e step hides it because it switches to euros and straight back before touching the form.
**Why it matters**: AC-36 and AC-37 meet on this screen; the two controls disagree about the saved currency, and an ordinary Save undoes a confirmed switch.
**Suggested fix**: Keep the draft relative to the saved profile: either key `ProfileForm` on the saved values (`key={`${profile.name}|${profile.deliveryCountry}|${profile.orderCurrency}`}`), or store only the fields the user touched and fall back to `profile` for the rest. Add a web test: on Settings, switch the currency in the header, then expect the select to show the new currency and Save to stay off.

## Minor

### 🟡 A session can still be opened for an account suspended or deleted at that moment, `packages/server-core/src/modules/auth/auth.service.ts:147`
**Status**: fixed. `createSession` locks the customer `FOR KEY SHARE` before reading its status (D-171). Tests: both races in `account-suspension.int.test.ts`.
**Problem**: `createSession` checks `isSuspended` and `userFor` with plain reads, then opens the session. A suspension or deletion that commits in between runs `revokeAll` before the new session row exists, so the customer ends with a live session on a suspended or deleted account. The guards check only the session row, never the status. With that session, quote, place and pay are still refused (`assertCanOrder`), but a suspended customer can still request a refund, edit the profile through `PATCH /account`, or delete the account. The suspension test proves the refusals with a session inserted after suspension (`stale`), so this state is expected, but nothing closes the window.
**Why it matters**: AC-34 says suspending ends every session in the same transaction; this race leaves one open. The window is small, but it is the one gap in the "no access while suspended" guarantee.
**Suggested fix**: In `createSession`, lock the customer row (`FOR SHARE`, or the `FOR KEY SHARE` that `lockForOrder` takes, which conflicts with the suspension's and deletion's `FOR UPDATE`) and read the status under that lock before opening the session. Then the suspension either waits and revokes the new session, or commits first and the verify sees it.

### 🟡 A render that started before the deletion can write the customer's name back into the stored body, `packages/server-core/src/modules/notifications/outbox/outbox.repository.ts:143`
**Status**: fixed. `storeRendering` is guarded on the recipient it rendered for, and a deletion ends unsent rows as `failed`, so a stale rendering is never stored or sent (D-172). Test in `email-pipeline.int.test.ts`.
**Problem**: `EmailDeliveryService.deliver` claims the row (`startAttempt`), renders from the variables it read, and stores the result with `storeRendering`, guarded only on `rendered_at is null`. If the deletion's `anonymise` commits between those two steps, it sees `rendered_at` null, so it changes only the variables and the recipient. `storeRendering` then writes a subject and bodies rendered from the old name and sets `rendered_at`, and the email goes to the old address.
**Why it matters**: AC-38 and D-151 promise that no stored body names the customer after a deletion; this race leaves one. The window is small (the time to render one email), but nothing repairs it later.
**Suggested fix**: Make `storeRendering` also require the recipient it rendered for (`to_email = started.toEmail`) and treat a miss as "changed under me": skip the send and let the next attempt render from the anonymised row. Or lock the row `FOR UPDATE` from claim to store, so the deletion waits for it.

### 🟡 Stored idempotent answers keep the old email for 24 hours, `packages/server-core/src/modules/account/account-deletion.service.ts:62`
**Status**: fixed. The deletion forgets the completed idempotency keys of the customer and their orders (D-173). Test in `account-deletion.int.test.ts`.
**Problem**: The `orders.place` and `payments.pay` answers stored in `idempotency_keys.response_body` hold `order.email`. The deletion does not touch them. A pay replay is still served after a deletion: `assertOwnerMayPay` refuses only `suspended`, and the guest order token still opens the order, so the stored body with the real address comes back for up to 24 hours.
**Why it matters**: Personal data outlives an anonymisation that the spec describes as complete for the order email snapshot. The exposure is limited (whoever holds the order token, only for 24 hours), but it is a copy of the email the deletion was meant to remove.
**Suggested fix**: Add an `IdempotencyService` method that deletes, or nulls the body of, the completed keys whose resource is the customer (`orders.place`) or one of their orders (`orders.pay`, `orders.refund`), and call it in the deletion transaction. A replay then runs again and finds the order already paid. Otherwise, write the 24 hour window down as a limitation next to D-152.

### 🟡 A deleted account can still be found by its placeholder email, `packages/server-core/src/modules/auth/auth.service.ts:211`
**Status**: fixed. `findByEmail` and `findByEmails` skip deleted rows, which covers login, checkout and coupon assignment (D-174). Test in `account-deletion.int.test.ts`.
**Problem**: `CustomersService.findByEmail` ignores `status`. A login request for `deleted-<id>@deleted.invalid` finds the deleted customer, inserts a `login_tokens` row and queues a `magic_link` email to the `.invalid` address. The checkout lookup answers that account's region, and a guest quote with it gets 401 `UNAUTHORIZED`. `AdminCouponsService.assign` (`admin/coupons/admin-coupons.service.ts:70`) also re-assigns a coupon to the deleted account, which AC-33 says is read only and AC-38 stripped of assignments.
**Why it matters**: No session can come of it (`userFor` refuses a deleted account), but it writes tokens and undeliverable mail. On a real SMTP server those rows end up in the failed emails list and the dead letter queue, and a write reaches a read only account.
**Suggested fix**: Treat `status = 'deleted'` as unknown in the email lookups. Either `findByEmail` and `findManyByEmails` skip deleted rows, or the login, checkout and coupon assignment callers do. Add a case to the deletion test.

### 🟡 A deleted account at placement answers 401, not the `CUSTOMER_CHANGED` that D-148 records, `packages/server-core/src/modules/customers/customers.errors.ts:29`
**Status**: fixed. A deleted account at placement is 409 `CUSTOMER_CHANGED`, as D-148 says (D-174). Test in `account-deletion.int.test.ts`.
**Problem**: `lockUnchangedCustomer` calls `assertCanOrder(current)` before the region comparison, and `assertCanOrder` throws a bare `UnauthorizedError` ("Authentication is required.") for a deleted account. D-148 says a deleted account answers `CUSTOMER_CHANGED`. For a guest whose email's account was deleted while the order was priced, a 401 is the wrong answer, and the web turns it into session wording.
**Why it matters**: The logged decision and the behaviour differ, and no test pins either.
**Suggested fix**: Pick one and make the code and D-148 say the same. `CUSTOMER_CHANGED` (409) fits both a session and a guest, and the web already handles it by re-reading the session and the quote. Add the concurrent case to `account-deletion.int.test.ts`.

### 🟡 Two new revocation and anonymisation queries scan whole tables, `packages/server-core/src/modules/auth/auth.repository.ts:109`
**Status**: fixed. Migration `0013_account_lookup_indexes.sql` adds `sessions (subject_id, kind) where revoked_at is null` and `email_outbox (to_email)` (D-175).
**Problem**: `revokeAllSessions` filters `sessions` by `(kind, subject_id)`, and no index covers it (the table has only the PK and the unique `session_hash`). `anonymise` ORs `to_email = ANY(...)` with the target conditions on `email_outbox` (`outbox.repository.ts:239`), and `to_email` has no index, so the whole OR becomes a sequential scan. Both tables only grow, and both scans run inside transactions that hold the customer and order locks.
**Why it matters**: Suspension and deletion get slower as sessions and emails pile up, and they hold row locks that placement and payment wait on for the whole scan.
**Suggested fix**: Add `sessions (subject_id, kind) where revoked_at is null` (or just `(subject_id)`) and `email_outbox (to_email)` in their schema files, plus a migration.

### 🟡 The concurrency claims of D-148 and D-149 have no test, `packages/server-core/test/integration/account-deletion.int.test.ts:342`
**Status**: fixed. Added placement racing a deletion (both orders of arrival), placement racing a suspension, the deleted account at placement, the verify racing a suspension and a deletion, the placeholder lookups and the Settings with header test.
**Problem**: The tests prove that a deletion waits for an order row held by pay or expiry. Nothing proves the main D-149 claim: an order placed while a deletion runs (holding `FOR KEY SHARE` on the customer) is seen and refuses the deletion, or, the other way round, a placement that waits for a deletion is refused. Nothing proves the D-148 path either: a suspension that commits while an order is priced is refused after the customer lock (the `assertCanOrder` in `lockUnchangedCustomer`). On the web, nothing covers the header switch while Settings is open (the Major above).
**Why it matters**: These are the branches that keep a deleted or suspended customer from placing an order, and the guide asks for tests on security relevant branching.
**Suggested fix**: Add the two interleavings with the hold and release pattern of the existing test: hold the customer lock in a transaction, start the placement, commit a deletion or suspension, release, and assert the answer and that no order row exists. Add the Settings and header test.

## Nits
- ⚪ `packages/server-core/src/modules/notifications/outbox/outbox.repository.ts:246`, the `reason` variable of an unrendered `refund_rejected` row (admin free text that may name the person) is kept; consider adding it to what `anonymiseFor` replaces.
  **Status**: fixed. `reason` is replaced with the removal notice like `name` (D-177).
- ⚪ `packages/server-core/src/modules/notifications/outbox/outbox.repository.ts:216`, an unsent row is left `pending` to the placeholder (D-151). On real SMTP it retries, fails and lands in the dead letter queue and the admin's failed emails. Marking such rows `failed` with a "recipient deleted" reason, or skipping them in delivery, would keep that list clean.
  **Status**: fixed. A row not yet sent ends as `failed` with a "recipient deleted" reason (D-172).
- ⚪ `packages/server-core/src/modules/orders/account/customer-orders.repository.ts:32`, `FOR NO KEY UPDATE` is enough for the deletion (it updates only `customer_email`) and would not block the `FOR KEY SHARE` that inserting a payment attempt or refund takes on the order.
  **Status**: fixed. `lockAll` takes `FOR NO KEY UPDATE` (D-177).
- ⚪ `packages/server-core/src/modules/customers/customers.service.ts:185`, `markDeleted` locks the customer row again right after the deletion's `lockForEdit`; the second `SELECT ... FOR UPDATE` is redundant.
  **Status**: fixed. `markDeleted` reads the row the caller locked with `lockForEdit` (D-177).
- ⚪ `apps/web/src/widgets/account-layout/ui/account-layout.tsx:30`, on a phone the active tab marker is the button's 1 px border (`border-b-primary-indicator` with no width), while the header links use `border-b-2`. A 2 px bottom border would match the header and the side nav.
  **Status**: fixed. The active item has a 2 px bottom border on a phone and falls back to 1 px on `lg` (D-177).
- ⚪ `packages/server-core/src/modules/account/account-overview.service.ts:20`, the Overview figures come from separate pool connections (`Promise.all`), so paid and refunded totals are not one snapshot. That is harmless with a 5 s refresh; it is noted only because "spent" subtracts across two of them.
  **Status**: skipped (the review calls it harmless: a 5 s refresh shows a consistent figure next time, and one snapshot would need a repeatable read transaction across two modules for no visible gain).
- ⚪ `packages/server-core/AGENTS.md:57`, the list of grouped subfolders does not name `modules/orders/account`.
  **Status**: fixed. `modules/orders/account` is named in `packages/server-core/AGENTS.md`.
- ⚪ `packages/server-core/src/modules/orders/account/customer-orders.service.ts:43`, `findPendingId` and `OrdersAdminService.hasPendingOrder` are two queries for the same rule; the admin list could use the new one.
  **Status**: fixed. The admin customers service uses `CustomerOrdersService.findPendingId`; `hasPendingOrder` is removed (D-177).

## Strengths
- The lock order is reasoned and written down: deletion takes the orders in ascending ID order, then the customer, and only then checks, which matches pay, expiry and refunds and cannot deadlock with placement's late `FOR KEY SHARE`. The pay and expiry interleaving is tested with a real held lock.
- The enumeration test compares status, body and type for an active, a suspended and an unknown email, asserts the 400 ms floor, the shared per email rate limit and that no login token exists. The suspended path mirrors the active one through the outbox, so the work done matches too.
- The suspended check in `PaymentsService.pay` sits before the idempotency claim, and `ShopperService` charges the checkout rate limit before refusing, so a suspended email cannot be probed for free.
- `OutboxRepository.anonymise` does the variable rewrite in one guarded SQL update (jsonb, only keys that exist, secrets included), and the deletion test asserts that no row about the customer still contains the name or the email.
- On the web, the typed email confirm compares like the server (trim, lower case), the 409 and 422 show inside the dialog with real links, and `useDeleteAccount` keeps the session query so the header updates at once.

## Test coverage
Backend: three new integration files cover suspension (admin action, audit, sessions, login answers, rate limits, old link, quote, place and pay refusals for a session and a guest, expiry and refunds continuing), self service (edit, audit actor, strict body, the 409 with `pendingOrderId`, the currency switch reaching quote and placement, Overview numbers per currency and own data only) and deletion (what changes and what stays, the audit row, old email as unknown, confirmation, both 409s, waiting on a held order row, admin deletion of active and suspended accounts, admin only). The placeholder email has a unit test. Untested: a placement racing a deletion, a suspension committing during placement, the deleted account answer at placement, the verify racing a suspension, and the placeholder email lookups.

Web: route tests cover the nav, Overview (figures, banners, server clock countdown, time up, empty state, skeleton, retry), Settings (read only email, dirty tracking, field and 409 errors, delete dialog states and outcomes), the header switch (confirm, re-quote, refusal, hidden for guests and admins) and the admin actions. Not covered: the header switch while Settings is open, which is where the Major lives. The e2e journey adds Overview and Settings steps, but its switch to euros and back masks the stale draft.
