# Whole app review before submission (2026-12-07)

Branch `feat/admin-links` at `94f5ba1`. Reviewed against the brief ("Fena — Full-Stack Engineering Assessment.pdf"), the root and nested `AGENTS.md`, `docs/initial-decisions.md`, specs 0001 to 0008 (all parts) and `ai-tasks/_root/0008-polish/reviews/decisions.md`. Nothing was edited or committed.

What was run: `pnpm typecheck`, `pnpm lint`, `pnpm format:check` (all clean), `pnpm test` (121 files, 1420 tests, all pass in 67 s against Testcontainers), `pnpm dev` with the compose services, about 40 `curl` probes of the API, and a Playwright script (`tools/e2e`'s Chromium) that walked the real app at 375 px and 1280 px in light and dark: guest browse, region switch, cart, checkout with an unknown and a known email, a refused and an accepted coupon, place, Pay (fail), Pay (success), wrong private token, login link request and confirm through Mailpit, every account page, a refund request, the admin login, every admin page, an order detail and a coupon detail, with per page checks for horizontal overflow, unnamed controls, unlabelled inputs, tap target size and console errors. The confirmation email was read from Mailpit and its arithmetic checked by hand.

## Summary

The application is in very good shape. Every functional requirement of the brief (7.1 to 7.5) is implemented and tested, the money, locking, idempotency, expiry and refund machinery is careful and well reasoned, security basics are all there, and the UI works at phone width in both themes with no overflow, unnamed control or unlabelled field found on any screen. The things that stand in the way of submission are not in the code: the README does not yet deliver what sections 8.2 to 8.7 of the brief ask for (seed accounts and the admin URL, an architecture diagram, decisions and assumptions in one place, known limitations, production readiness, AI usage). Below that there is one operational gap worth closing (the api happily serves 500s against a database that is behind on migrations, which is exactly the state the dev database was in when this review started), a handful of product dead ends, and small UX and accessibility nits.

Counts: Blocker 1, Major 4, Minor 24, Nit 12.

## Top 10

1. **Blocker** (1.1) The README does not meet deliverables 8.2 to 8.7: no seed accounts or coupon codes, no `/admin/login` URL, no architecture diagram, no decisions, assumptions, limitations, production readiness or AI usage write up. A reviewer following it cannot check out or log in.
2. **Major** (6.1) The api starts and serves traffic against a database that is behind on migrations; every order page, pay and reorder answered 500 `INTERNAL_ERROR` on the dev stack until `pnpm db:migrate` was run. Add a pending migrations check at boot (fail fast or log loudly).
3. **Major** (6.2) The email retry budget is about 75 s (5 attempts, 5 s doubling), so a short SMTP outage dead letters every email and the admin must retry them one at a time. Brief 7.3 asks that temporary failures not lose notifications; nothing is lost, but recovery is manual.
4. **Major** (2.1) A customer who had an account at order time but checked out as a guest cannot request a refund without logging in, and the order page's "Log in" for that case does not carry `next`, so after the magic link they land on the account overview and must find the order again.
5. **Major** (3.1) Admin date filters are UTC days while every time on screen is the browser's local time, so for a UK admin in summer (or anyone outside UTC) a "Created from" filter misses or includes the hour either side of midnight, with no hint that the filter is UTC.
6. **Minor** (5.1) An error toast lives forever: "Payment failed: Card declined" stays on the page after the next attempt succeeds, next to "Payment received".
7. **Minor** (2.2) No "buy again" for a paid order: Reorder exists only for expired orders.
8. **Minor** (2.3) An admin has no action on an order: cannot expire or cancel a pending order, resend a confirmation, or open a refund on a customer's behalf (brief 7.5 "perform available order-related actions" is met for the customer only).
9. **Minor** (5.2) A malformed login link (token shorter than 16 characters, as a truncated copy and paste gives) is answered 400 by the api and shown as "Something went wrong on our side" instead of "This login link is not valid".
10. **Minor** (5.3) Several tap targets are under the 24 px WCAG 2.2 AA minimum: the toast close button (20 × 20), the "Back to the shop" and "My orders" back links (20 px tall), "Log in" inline links (18 px), the dashboard count links (9 × 18 for a one digit count).

## Strengths

- Money is integer minor units end to end with BigInt half up rounding, discount before VAT, per line rounding, totals as sums, snapshots on the order and CHECK constraints that make a wrong total impossible to store. The confirmation email for the walked order (`€164.94 + €110.69`, discount `€24.90`, VAT `€51.54`, total `€275.63`) is arithmetically exact.
- Payment vs expiry is settled by a row lock held through the provider call plus guarded updates, with the expiry judged on `clock_timestamp()` at the update; the order of locks (products ascending, coupon, customer; order, products, redemption, customer for existing orders) is written down and followed.
- Idempotency keys for place, pay and refund are claimed in Postgres with a lease, scoped per endpoint and resource, hash the body (422 on reuse), 409 while in flight, and the web keeps the key across a lost answer or a 409.
- The outbox is written in the business transaction, rendered once, sent at least once, dead lettered after the last attempt and visible in the admin with a retry; the relay re-queues rows stuck in `queued`; delivery is `storeRendering` guarded on the recipient so a deletion cannot leak.
- Auth: single use hashed tokens in the URL fragment, POSTed by the page (scanner safe), hashed Postgres sessions that slide at most once a minute, `httpOnly` `SameSite=Lax` `Secure` cookie, Origin guard, Helmet, CORS allowlist, body limit, per email and per IP login limits that never leak existence, a fixed minimum response time for login link requests, `AUTH_LOG_MAGIC_LINKS` refused in production.
- Every list is keyset paged with cursors bound to their sort and filters, with `EXPLAIN` tests that forbid sequential scans.
- Accessibility: no overflow at 375 px on any of about 40 screens, every button and input named, one `h1` per page, `lang`, skeletons with `aria-busy`, a contrast script run as a test in both themes, `alertdialog` confirms with Cancel focused first.
- The test suite is the kind the brief asks for: unit tests on the pure domain, Supertest integration tests on real Postgres, Redis and Mailpit for the races (last unit, pay vs expiry, two keys), the email pipeline, every admin route's guard, paging plans, and four Playwright journeys.

## 1. Brief compliance

| Requirement | Status | Evidence |
| --- | --- | --- |
| 7.1 browse, multi product and quantity orders | Met | `GET /products`, browser cart, `POST /orders/quote`, `POST /orders` with `items[]` (`packages/shared/src/orders/order.ts`) |
| 7.1 email required; unknown email refused | Met | `POST /checkout/customer` 404 `CUSTOMER_NOT_FOUND`; walk screenshot `checkout-unknown-email` |
| 7.1 eligible coupon | Met | `coupons/domain/coupon-rules.ts`, 5 refusal codes, category coupons, `maxRedemptions`, guest sees `COUPON_UNKNOWN` for an unassigned code |
| 7.1 UK and Ireland, standard VAT per delivery country | Met | `settings.vatRates` GB 20, IE 23, frozen on the order |
| 7.1 review lines, quantities, discount, tax, total | Met | quote and order pages show per line net, discount, VAT and the breakdown |
| 7.2 simulate success and failure | Met | Pay (success) and Pay (fail), attempt rows |
| 7.2 expire after 10 minutes, browser independent | Met | delayed BullMQ job + 60 s sweeper, `expires_at` on the database clock; `@slow` e2e journey |
| 7.3 confirmation email with details; never delays or breaks payment; temporary failure handled | Met (see 6.2) | outbox row in the pay transaction, worker sends, retries, DLQ, admin retry |
| 7.4 full refund of a paid order, simulated | Met | request, approve or reject, simulate, worker, sweeper, emails |
| 7.5 list orders, detail, statuses, actions | Met | My orders, order page, timeline, pay, reorder, refund; admin orders |
| 6.1 and 6.2 data structures | Met and extended | coupons split into three tables, `customers.status`, `products.icon`, documented |
| 8.1 source | Met | repo |
| 8.2 setup instructions | **Partly** | commands yes; seed accounts, coupon codes, admin URL, what to expect in Mailpit: no (1.1) |
| 8.3 architecture diagram | **Missing** | nothing in `docs/` or the README (1.1) |
| 8.4 decisions, assumptions, limitations | **Scattered** | `docs/initial-decisions.md` and 1,900 lines of `decisions.md` across 8 specs; no one page a reviewer is pointed at; no "known limitations" list (1.1) |
| 8.5 tests | Met | 1420 tests, four journeys, CI runs both |
| 8.6 production readiness | **Missing** | two lines in `docs/initial-decisions.md` ("Production only, documented, not built"); no section (1.1) |
| 8.7 AI usage | **Missing** | the `ai-tasks/` tree is evidence but there is no summary or representative examples (1.1) |

### 1.1 Blocker: the README does not deliver 8.2 to 8.7

- Where: `README.md`, `docs/README.md`, `docs/initial-decisions.md`.
- What is wrong: the README is a commands reference. It never names `seed-customer-gb@example.com`, `seed-customer-ie@example.com`, `seed-admin@example.com`, the coupon codes, that `/admin/login` must be typed by hand, or that every email lands in Mailpit on :8025. There is no architecture diagram, no "decisions and assumptions" page (the initial decisions file is a planning snapshot that says the real decisions live in eight `decisions.md` files), no known limitations list, no production readiness section and no AI usage summary. `docs/initial-decisions.md` itself ends with "Then docs: README, architecture diagram, decisions, AI usage", which is the work still to do.
- Failure scenario: a reviewer clones, runs `pnpm bootstrap && pnpm dev`, adds a product, reaches checkout, types their own email and is told "No account found for this email", with nowhere to learn which email to use. They never find the admin.
- Fix: add to the README (or `docs/`) a "Try it" section (seed accounts, coupons, admin URL, Mailpit), a diagram (Mermaid is fine; api × N behind a load balancer, worker × N by `WORKER_QUEUES`, Postgres as the source of truth, Redis for BullMQ and rate limits, SMTP; the flows place, pay, outbox, expiry, refund), a one page "Decisions and assumptions" that links the detailed logs, a "Known limitations" list (audit rows keep pre deletion values; a real provider needs a payment in progress state instead of a row lock held through the call; UTC day filters; no partial refunds; one coupon per order; the rate limiter fails open on a Redis outage; no worker health endpoint), a "Production readiness" list (secrets manager, managed Postgres with backups and `CONCURRENTLY` index builds, Redis persistence, a real SMTP provider with bounce handling, a real payment provider with webhooks, OpenTelemetry and alerts on the DLQ and outbox lag, probes, a CDN for the SPA, a WAF or stricter per route limits), and an "AI assisted development" section pointing at `ai-tasks/_root/*/spec.md` and the `reviews/` folders as the representative examples.

## 2. Product gaps and dead ends

### 2.1 Major: a guest's paid order has no path to a refund that keeps the order

**Status**: fixed (the refund note's and the not found panel's "Log in" carry `next` = the order path, D-217)

- Where: `apps/web/src/pages/shop/order-detail/ui/refund-panel.tsx:48-60`; `track-orders-card.tsx:49` (this one does pass `next: routePaths.accountOrders`).
- What is wrong: the refund panel says "Refunds are requested from your account. Log in with the email of this order" and links to `/login` without `next`. The brief's checkout is email first with no login wall, so most refund requests will start from a private link.
- Failure scenario: a guest opens the private link two weeks later, clicks Log in, gets the magic link, lands on `/account` (Overview), and has to find the order in the list before they can request the refund.
- Fix: pass `next` as the order page path (without the fragment) so the customer lands back on the order with the refund button available; or offer "Log in to request a refund" as a one click login link request like "Track your orders" does.

### 2.2 Minor: no "buy again" for a paid or refunded order

**Status**: fixed (reorder allowed for any non pending order, "Buy these items again", `ORDER_STILL_PENDING`, D-218)

- Where: `packages/server-core/src/modules/orders/reorder/order-reorder.service.ts:17` (`if (order.paymentStatus !== 'expired') throw new OrderNotExpiredError()`), `reorder-panel.tsx` only shown for expired orders.
- Scenario: a customer wants the same items again; they must rebuild the cart by hand.
- Fix: allow reorder for any non pending order (the plan already re-prices and re-validates everything); keep the "Reorder" copy for expired and use "Buy again" for paid.

### 2.3 Minor: the admin has no action on an order

**Status**: fixed (expire now, resend confirmation, request a refund for the customer: three audited, idempotent `/api/admin/orders/:id/...` routes with confirm dialogs, D-219 to D-222)

- Where: `modules/admin/orders/admin-orders.controller.ts` has only two `GET`s; the admin order page has no buttons except links.
- Scenario: a customer phones to cancel a pending order, or says the confirmation never arrived (the outbox row is `sent`), or asks for a refund by phone; the admin can do none of these. Brief 7.5 "perform available order-related actions" is only met for the customer.
- Fix (recommended set, each an audited service method): "Expire now" on a pending order (reuses `OrderLifecycleService.expire` with a `trigger: 'admin'`), "Resend confirmation" (a new outbox row), and "Open a refund" on a paid order on the customer's behalf (reuses `RefundsService.request` with an admin actor). Each is small because the services exist.

### 2.4 Minor: a logged in customer cannot see the private link of their guest order, and a guest cannot recover a lost link

**Status**: fixed (the confirmation email links to `/orders/:id`, the not found panel says so and its "Log in" carries `next`, D-217 and D-230)

- Where: `private-link-card.tsx` (shown only when the fragment holds a token), `order-detail-page.tsx` not found panel.
- Scenario: a guest closes the tab before copying the link; nothing ever sends it (the confirmation email carries no link, see 3.6), so the only way back is to log in.
- Fix: put a link to the order in the confirmation email (a plain `/orders/:id` link works once logged in; a guest gets the "log in" page with `next`), and say in the not found panel that the email has the link.

### 2.5 Minor: the "contact support" fix is complete, with one leftover

**Status**: skipped (the leftover is a README sentence, which the engineer writes, D-236)

- Checked: `SupportLink`, `SuspendedSupportLink` and `NeedHelp` are used on the footer, 404, error page, settings (two places), the verify page for a suspended account, the cart and review card quote refusals and the pay toast. `grep -rn "contact support" apps/web/src packages/shared/src packages/server-core/src` finds no bare phrase. The `account_suspended` template carries `{{supportEmail}}` and migration 0017 upgrades a stored default. Every email has `Reply-To` and a footer with the address (verified in Mailpit).
- Leftover: the support address is the seeded `support@fena-test-task.example`, which is in the `.example` TLD; fine for the demo, but the README should say where to change it (Admin → Settings → Email) since it appears in every email.

### 2.6 Minor: suspended account notices are unbounded relative to the customer

**Status**: fixed (once per suspension, D-227)

- Where: `auth.service.ts:112` `queueSuspendedNotice`.
- Scenario: anyone who knows a suspended customer's email can make the shop send that customer an "Your account is suspended" email five times every 15 minutes, forever (the per email limit is the only cap).
- Fix: send the notice at most once per suspension (a `notified_at` on the customer or a check for an existing unsent or recently sent `account_suspended` row).

### 2.7 Minor: the checkout tells a shopper "a few minutes" instead of the real deadline

**Status**: fixed (`GET /config` carries `orderExpiryMinutes`, D-231)

- Where: `order-review-card.tsx:118` "You have a few minutes to pay after placing the order."; `GET /products` already returns `maxQuantityPerLine` but not `orderExpiryMinutes`.
- Fix: expose `orderExpiryMinutes` in the product list or `GET /config` (it is not sensitive) and say "You have 10 minutes to pay".

### 2.8 Minor: an admin cannot see why a login failed for a customer (support dead end)

**Status**: fixed (`auth.login_failed` targets the token's account, D-228)

- Where: the audit log stores `auth.login_failed` with `reason` but a suspended customer's attempt is targeted at the customer only when the link request was made; a customer who says "my link does not work" leaves no row the admin can find by customer (the audit `actor` is anonymous and there is no target).
- Fix: when the token row exists, target the `auth.login_failed` row at its subject so it appears under the customer's history.

### 2.9 Nit: pending orders of a guest are invisible to the customer until they log in, and the Overview's "Pay" banner only covers logged in sessions

**Status**: skipped (by design, and the review asks only for a line in the limitations, which is README work, D-236)

- This is by design (guest orders belong to the customer record), just worth a line in the limitations.

## 3. Behaviour correctness

### 3.1 Major: admin date filters are UTC days, times on screen are local

**Status**: fixed (`tz` on the three lists, days read in the browser's zone, tested across a London clock change, D-223 and D-224)

- Where: `packages/server-core/src/infrastructure/database/sql.ts:10-21` (`dayRange` casts `from::date` and `to::date + 1` `at time zone 'UTC'`); `apps/web/src/shared/lib/time/format-date.ts` (`toLocaleString`, browser zone); `widgets/admin-layout/ui/date-range-filter.tsx` has no zone hint. D-49 says "the server's time zone and inclusive end date are untouched" so the UTC choice is deliberate, but the mismatch with the displayed times is not addressed.
- Failure scenario: an admin in London in July sees an order "placed 8 Jul 2026, 00:30", filters "Created from 8 Jul" and the order is not in the list (it is 7 Jul 23:30 UTC). The dashboard links built from `windowStartDay` have the same off by an hour edge.
- Fix (recommended): send the browser's offset (or an explicit `tz` from the admin's profile) and let `dayRange` do `at time zone $tz`; or, cheaper, label the two pickers "(UTC days)" and format admin times in UTC so both agree.

### 3.2 Minor: an error toast is never dismissed by a later success

**Status**: fixed (one toast id, dismissed when the next attempt starts, D-233)

- Where: `apps/web/src/shared/ui/sonner.tsx` (`duration: Infinity` on error, D-104); `pages/shop/order-detail/api/pay-order-mutation.tsx` shows `toast.error` on a failed attempt and nothing on success.
- Scenario (seen in the walk, screenshot `order-paid-375-light`): Pay (fail) then Pay (success); the page says "Payment received" while the red "Payment failed: Card declined. Your order is still open" toast stays until closed. Both statements are on screen at once.
- Fix: keep the toast id (`toast.error(..., { id: 'pay' })`) and `toast.dismiss('pay')` on a later success, or give a failed attempt a finite duration since the page itself shows the attempt in the timeline.

### 3.3 Minor: a malformed login link reads as a server error

**Status**: fixed (a 400 on the token field reads as an invalid link, D-234)

- Where: `packages/shared/src/auth/auth.ts` `createSessionRequestSchema` (`token` min 16), `pages/auth/login-verify` maps only the four `LOGIN_LINK_*` codes; a 400 `VALIDATION_FAILED` falls to "Something went wrong on our side. Try again, or request a new link" (screenshot `login-verify-refused-1280-dark`).
- Scenario: a mail client wraps the link and the token is cut; the person is told the server is broken.
- Fix: treat a 400 on `token` as `LOGIN_LINK_INVALID` in the page (or relax the schema and let the server answer `LOGIN_LINK_INVALID`).

### 3.4 Minor: `expires_at` is measured from transaction start, not from the insert

**Status**: fixed (`clock_timestamp()` in the insert, D-229)

- Where: `orders.repository.ts:19-29` uses `now()` (transaction start) while `placeInTransaction` first locks products and the coupon and re-prices.
- Scenario: under lock contention (a busy coupon with `maxRedemptions`, or an admin stock edit holding a product row), the ten minutes start before the order exists; the countdown the customer sees is shorter by the wait. Milliseconds normally; seconds under load.
- Fix: use `clock_timestamp()` in the insert, as `markExpired` already does.

### 3.5 Minor: a replayed placement invalidates the first private link

**Status**: fixed (the review's first option: design kept and documented, because a replay only follows a lost answer, D-232)

- Where: `orders.service.ts:120-125` `issueReplayToken` replaces `access_token_hash` on every replay.
- Scenario: two tabs or a retried request after the answer did arrive (the web keeps the key only on a lost answer, but a proxy retry or a second tab with the same stored key can replay); the link the customer already copied stops working with a 404.
- Fix: store the token hash as part of the idempotency answer is impossible (secret), so keep the current design but document it; or hand out a second token (a small `order_access_tokens` table) instead of replacing the first.

### 3.6 Minor: the confirmation email has no link to the order and no VAT rate or country

**Status**: fixed (`vatRatePercent`, `deliveryCountry`, `orderUrl`, migration 0018, D-230)

- Where: `payments/domain/confirmation-email.ts`, `EMAIL_TEMPLATE_DEFINITIONS.order_confirmation`.
- Scenario: the email says "VAT: €51.54" with no rate or country, and gives the customer nothing to click to see the order or request a refund.
- Fix: add `vatRatePercent`, `deliveryCountry` and `orderUrl` variables (web origin is already known to the api through `ApiConfig.webOrigins`).

### 3.7 Nit: coupon discount is rounded per line, so the order discount can differ by a penny or two from `pct × subtotal`

**Status**: skipped (the review only asks for a sentence in the assumptions, which is README work, D-236)

- Documented (AGENTS, D on pricing) and consistent with the stored line totals; worth one sentence in the assumptions so a reviewer checking `10% of €248.99 = €24.90` is not surprised by other carts.

### 3.8 Nit: `completedOrdersCount` stays after a refund, and "Spent" subtracts refunds

**Status**: skipped (the review only asks to list it in the assumptions, which is README work, D-236)

- Both deliberate (D-153, spec 6 AC-6); list in the assumptions.

### 3.9 Checked and clean

- Pricing unit tests cover GBP and EUR, both VAT rates, half up rounding, category coupons; the walked quote and email were recomputed by hand and match.
- State machines: `refund-state.ts` transitions and `allowedSources` guarded updates; `orders_paid_at_check`, `refunds_*_check` CHECKs keep the row consistent even if code slips.
- Races: last unit, two keys, pay vs expiry, two parallel coupon redemptions, a suspension during placement (`lockUnchangedCustomer`), deletion vs placement (`FOR KEY SHARE` on the customer) are all covered by integration tests; the lock order analysis in `AGENTS.md` holds (an expiry's customer counter update takes `FOR NO KEY UPDATE`, which does not conflict with a placement's `FOR KEY SHARE`, so no cycle).
- Keyset paging: walked forward, back, Last, First and with an invalid cursor in the browser; `?cursor=garbage` shows the stale cursor notice (screenshot `admin-orders-bad-cursor`).
- Clock: every deadline is database time (`now()`, `clock_timestamp()`), the countdown uses `serverTime` from the answer, the expiry job re-delays itself when it wakes early.
- Email content: subject, body, Reply-To, footer and plain text part verified in Mailpit; amounts carry the currency sign; the lines list sums to the total.

## 4. Security and privacy

### 4.1 Minor: audit rows keep personal data after an account deletion

**Status**: fixed (targeted redaction in the deletion's transaction behind a narrow trigger exception, migration 0019, D-225)

- Where: `AccountDeletionService.delete`, D-152 ("earlier audit rows keep their values; the audit log is append only, the documented limitation"); `customer.updated` rows store `changes.email` and `changes.name` before and after; `customer.suspended` rows store the free text reason.
- Scenario: a GDPR erasure request is answered "done", yet the admin audit log still shows the old name and email on every edit row and the suspension reason, forever.
- Fix: keep append only for integrity but allow a targeted redaction: an `audit_logs.redacted_at` plus a trigger exception for a `metadata` rewrite of the named keys, done inside the deletion transaction; or at least name this in the README limitations (it is only in a decisions file today).

### 4.2 Minor: the admin session is a 7 day sliding session with no step up

**Status**: fixed (admin session slides 12 hours, ends 24 hours after the login; customers unchanged; SSO or a second factor stays a production note, D-226)

- Where: `SESSION_TTL_DAYS = 7` shared by customers and admins (`packages/shared/src/auth/auth.ts`).
- Scenario: a staff laptop left logged in stays in the admin for a week of use; there is no "log out everywhere" and no list of sessions (spec 3 non goal).
- Fix: a shorter admin TTL (hours) and, in the production notes, SSO or a second factor for staff.

### 4.3 Nit: HSTS is sent on plain HTTP in development

**Status**: fixed (HSTS is off when `NODE_ENV` is development, D-235)

- Where: `bootstrap.ts` `app.use(helmet())`; `curl -i http://localhost:8888/api/health/ready` shows `Strict-Transport-Security`. Browsers ignore it over HTTP so it is harmless locally; in production behind TLS it is right. Only note it so nobody is surprised.

### 4.4 Checked and clean

- Every route under `/api/admin` is behind `AdminGuard` (`admin-access.int.test.ts` reads the route table from the running app and proves 401 and 403); Bull Board at `/api/admin/queues` answered 401 to curl and 200 to the admin session, read only.
- Every customer read goes through `assertOwnedBy` or the private token with a constant time compare; a wrong token, another customer's order and a malformed ID are all 404 (verified by curl and in the browser).
- Session cookie `httpOnly; SameSite=Lax; Secure` outside development, only a hash stored, revoked on logout, suspension and deletion.
- Login tokens: 32 random bytes, hashed, single use by a guarded update, 15 minutes, in the URL fragment, POSTed by the page; `next` validated by `isSafeRedirectPath` (curl with `//evil` is 400); admin and customer tokens never cross.
- Rate limits: 5 per email and 20 per IP on login links (no existence leak, fixed 400 ms minimum), 10 per IP lookups, quote 60, place 20, pay 10 per order, 30 per IP session creations, general 300 reads and 60 writes a minute per session or IP; 429 carries `Retry-After` and it is exposed through CORS.
- Input: zod on every body and query (`VALIDATION_FAILED` with field paths), body limit 100 kB (413 verified), product names, coupon codes and customer names rendered by React; emails are Markdown with `html: false`, values backslash escaped, `sanitize-html` after render, `javascript:` scheme excluded, subject stripped of control characters, `Reply-To` from a `z.email()` validated setting; the admin preview is a sandboxed iframe.
- CSRF: `SameSite=Lax` plus `OriginGuard` (Origin, else `Sec-Fetch-Site`, else Referer); CORS allowlist with credentials; a disallowed origin gets no `Access-Control-Allow-Origin` (verified).
- Errors: one `application/problem+json` shape, 5xx never leak a message or stack (verified), request IDs in every answer; pino redacts cookies and scrubs emails in messages.
- Secrets: none in the repo; `.env` files are ignored and never read in this review; `AUTH_LOG_MAGIC_LINKS=true` is refused with `NODE_ENV=production`.
- Anonymisation: name, email, outbox rows (recipient, variables, stored bodies), refund rejection reasons, coupon assignments, idempotency answers and sessions are all handled in one transaction; orders keep amounts; the placeholder `deleted-<id>@deleted.invalid` cannot receive mail and is refused by the retry.

## 5. Frontend quality

### 5.1 Minor: tap targets under 24 px (WCAG 2.2 2.5.8 AA)

**Status**: fixed (24 px minimum on the Sonner close button, `BackLink`, `TextLink` and `CountLink`, checked in Chromium at 375 px, D-245)

- Where (from the DOM check at both widths): the Sonner close button `20 × 20` (`shared/ui/sonner.tsx`); `BackLink` "Back to the shop" and "My orders" `131 × 20` and `86 × 20` (`shared/ui/back-link.tsx`); the refund panel's inline "Log in" `39 × 18`; the dashboard `CountLink`s `9 × 18` for a one digit count and `15 × 31` for the status counts; order number links in admin tables `~70 × 18`.
- Scenario: on a phone the close button of a permanent error toast is hard to hit; the 2.5.8 inline exception covers links inside a sentence but not standalone links and buttons.
- Fix: give the close button `size-6` and a padded hit area, `py-1` on `BackLink`, and a `min-h-6` with vertical padding on `TextLink` and `CountLink` (the row stays the same height).

### 5.2 Minor: wide admin tables and the account tab bar scroll sideways with no visible cue

**Status**: fixed (`ScrollFade` mask on every table and the account tab bar, a focusable named region, and a card layout for the refunds queue on a phone, D-246)

- Where: screenshots `admin-orders-375-light`, `admin-refunds-375-light` (the Status, Amount and Approve, Reject, Simulate controls are off screen to the right; the status badges are clipped mid word), `overview-375-light` (the account tab bar cuts "Refu…").
- Scenario: an admin on a phone opens the refunds queue and sees only Order and Customer; the actions exist but nothing says "scroll".
- Fix: a fading edge (`mask-image`) or a "scroll for more" affordance on `DataTable`'s container, and on a phone a card layout for the refunds queue (it has only four columns and three actions); for the account nav the same fade.

### 5.3 Minor: a pending order placed as a guest keeps the guest header

**Status**: fixed (a guest's region pick follows the placed order's country, D-248)

- Where: `storefront-layout.tsx`, screenshot `order-paid-375-light`: the order is in EUR for Ireland while the header shows "GB £" (the guest's region pick).
- Scenario: a shopper who just saw their prices re-quoted for Ireland now sees a header that says they shop in pounds; the next product page shows GBP prices again.
- Fix: after a successful placement by a guest, set the region pick to the order's country (`guestRegionStore.set(order.country)`), since the account's region is now known.

### 5.4 Minor: the pager at 375 px shows icon only buttons

**Status**: fixed (decided for the documented look: icon and text on every width, wrapping on a phone; the docs now match, D-247)

- Where: `shared/ui/pagination.tsx`; screenshot `my-orders-375-dark` shows `«‹›»` only, while `apps/web/AGENTS.md` and D-137 say "buttons show icon and text on every width and wrap onto a second line on a phone". Accessible names are correct, so this is a doc versus look drift, not an a11y failure; decide which one is wanted.

### 5.5 Minor: the guest's "not found" panel offers "Log in" without `next`

**Status**: fixed (done earlier with the `next` on every order login link, D-217)

- Where: `order-detail-page.tsx:33` (`NavLink to={routePaths.login}`); after login the person lands on the Overview and has to find the order.
- Fix: `loginUrl('customer', `/orders/${orderId}`)`.

### 5.6 Nit: the refund panel's "Log in" and the checkout "Log in instead" are plain underlined links styled by hand

**Status**: fixed (both are `TextLink` since D-217)

- Where: `refund-panel.tsx:51-58` repeats the `TextLink` classes; AGENTS says `TextLink` is "the one link look". Use it.

### 5.7 Nit: the checkout email hint repeats the error wording

**Status**: fixed (the hint drops the repeated sentence while the server's answer is shown, D-248)

- Where: `email-step.tsx:40` hint "Use the email registered with your account" and the server's 404 detail "No account found for this email. Use the email registered with your account." appear together on an unknown email (screenshot `checkout-unknown-email`). Drop the sentence from the hint once an error is shown.

### 5.8 Nit: the order page title tag is set before the order loads

**Status**: fixed (the title uses the reference from the address, so the tab no longer flashes, D-248)

- `order-detail-page.tsx` sets `<title>Order · Fena Test Task</title>` then `Order C35D7139 · …`; fine, only mentioning that the tab flashes.

### 5.9 Checked and clean

- Both themes on every screen: contrast is checked by `scripts/contrast.test.ts`; the walk screenshots in dark show readable badges, toasts and focus rings; the staff login gradient and the navy primary read well in both.
- No horizontal overflow at 375 px on any of the 40 screens checked; `<html lang="en">`; one `h1` per page; every visible button, link and input has a name or label (the two `select aria-hidden` hits are Radix Select's hidden native element, a false positive).
- Loading, empty and error states exist everywhere (`load-states.test.tsx` lists them); the 404, the error boundary, the empty cart, the empty account lists and "No refunds match these filters" were all seen.
- Keyboard: dialogs trap focus and return it, the refusal heading is focused on the verify page, the icon picker has roving focus, tabs replace history on arrow keys.
- Copy is consistent and plain; the only inconsistency found is "payment attempts" versus "payments" in the account nav ("Payments" page lists attempts, which the status line calls "payment attempts").

## 6. Operations

### 6.1 Major: no check for pending migrations at boot

**Status**: fixed (the api and the worker refuse to start naming the missing migrations, `/health/ready` reports `migrations`, `pnpm dev` runs `db:migrate`, D-237 and D-238)

- Where: `apps/api/src/*` and `packages/server-core/src/bootstrap.ts` start without looking at `drizzle.__drizzle_migrations`; the rule "apps never migrate on startup" is right, but nothing verifies the schema either.
- Evidence: the dev database on this machine had 15 of 18 migrations applied. The api started cleanly, `/api/health/ready` said `ok`, the product list and quote worked, and every `GET /orders/:id`, pay, reorder and timeline answered 500 `INTERNAL_ERROR` ("Failed query: select … coupon_id … from orders"). The web showed "We could not load this order" with no hint. Running `pnpm db:migrate` fixed it.
- Failure scenario in production: a deploy whose migration step failed or was skipped serves a broken shop while every probe is green.
- Fix: at boot (api and worker), compare the journal in `drizzle/meta/_journal.json` with the applied rows and either refuse to start (recommended for the api) or log an error and mark `/health/ready` not ready; the `database-scripts.int.test.ts` already has the pieces.

### 6.2 Major: email retries give up in about 75 seconds

**Status**: fixed (10 attempts over about two hours with a capped exponential backoff, login links give up after 5, a confirmed Retry all on the failed emails page, D-239 to D-241)

- Where: `notifications/jobs/email-job.ts` `DEFAULT_EMAIL_JOB_OPTIONS` (5 attempts, exponential from 5 s: 5, 10, 20, 40 s), then `failed` and the DLQ; the admin "Failed emails" page retries one row per click (`POST /admin/emails/:id/retry`).
- Failure scenario: SMTP is down for ten minutes; every confirmation, login link and refund email of those ten minutes is `failed`, the dashboard shows the count, and the admin has to click retry once per email. A login link that failed is useless anyway (15 minute TTL), so the customer also needs to know to ask again.
- Fix: a longer schedule (for example 8 attempts up to an hour apart, or BullMQ's custom backoff with a cap), a "Retry all failed" action (one audited service method over `pageFailed`), and, for `magic_link` rows, give up early and let the person request a new link.

### 6.3 Minor: the worker has no liveness or readiness signal

**Status**: fixed (a Redis heartbeat per worker read at `GET /api/health/worker`, no port; the alerts on the oldest pending outbox row and order are production notes, D-242)

- Where: `apps/worker` opens no port by design; `WorkerRunner` logs "Worker consuming queues" and that is all an orchestrator can see.
- Scenario: the worker's Redis connection dies and BullMQ reconnects forever; nothing restarts it and no order expires.
- Fix: a tiny HTTP `/health/live` in the worker (or a heartbeat key in Redis that the api's readiness reads), and an alert on "oldest pending outbox row" and "oldest overdue pending order", which the production notes should name.

### 6.4 Minor: the DEBUG log repeats four "scheduled every N ms" lines every 15 seconds

**Status**: fixed (logged once, and again only when a schedule was missing, D-243)

- Where: `queues.service.ts:scheduleEvery` logs at `debug`, called by `WorkerRunner.refreshSchedules` on the 15 s timer; the dev worker log is mostly these lines.
- Fix: log once at start and only when a schedule was missing on refresh (`upsertJobScheduler` returns the job; compare or keep a flag).

### 6.5 Minor: migration 0014 backfills and 0016 builds indexes inside a transaction

**Status**: fixed (both are applied, so not rewritten; the production procedure is written in `packages/server-core/AGENTS.md`, D-244)

- Where: `drizzle/0014_admin_link_filters.sql` (`UPDATE orders … FROM coupon_redemptions` over the whole table), `0016_maintenance_purge_indexes.sql` (`CREATE INDEX` without `CONCURRENTLY`, documented in `packages/server-core/AGENTS.md`).
- Scenario: on a large `orders` table the backfill takes a row lock on every order with a coupon and blocks payments and expiries for the duration.
- Fix: for the README's production notes: batch the backfill, build indexes `CONCURRENTLY` outside the transaction; nothing to change for the assessment.

### 6.6 Nit: CI `check` job has no `timeout-minutes`

**Status**: fixed (`timeout-minutes: 20`, D-244)

- `.github/workflows/ci.yml`: the `e2e` job has 15, `check` none; a hung Testcontainers pull runs for six hours. Add `timeout-minutes: 20`.

### 6.7 Nit: `pnpm dev` does not run `db:migrate`

**Status**: fixed (`pnpm dev` runs `db:migrate` after `infra:up`, D-238)

- `package.json` `dev` runs `setup:env` and `infra:up`; `bootstrap` migrates. This is the gap that produced 6.1 on this machine after switching branches. Either add `db:migrate` to `dev` (it is idempotent and fast) or at least print the pending count (6.1).

### 6.8 Checked and clean

- Queues: one worker per enabled queue, `WORKER_QUEUES` to split deployments, fixed scheduler IDs with a 15 s refresh so a Redis flush heals, idempotent handlers, `removeOnComplete`, failed jobs kept, a DLQ queue, `Retry-After` on everything. Redis is `noeviction` with AOF.
- Sweepers: expiry (60 s), refund (30 s, stuck after 60 s), outbox relay (3 s, stuck after 5 min), maintenance (hourly, batched `SKIP LOCKED` deletes with caps and indexes).
- Health: `/health/live` and `/health/ready` (Postgres and Redis probed with a 2 s timeout, 503 with the failing dependency named).
- Logs: pino JSON in production, request id end to end (HTTP, audit rows, jobs), no cookies, no query strings, emails scrubbed.
- Config: one zod schema per process, fails fast with the variable named (`startup.test.ts`), `db:reset` refuses production.
- Fresh clone: `pnpm install` (hooks), `pnpm bootstrap`, `pnpm dev` work as documented; `scripts/infra-up.mjs` starts Docker Desktop; `setup:env` never overwrites.
- Graceful shutdown: SIGTERM closes workers and the server with an 8 s cap.

## 7. Code and tests

### 7.1 Minor: `apps/web/AGENTS.md` and `packages/server-core/AGENTS.md` have drifted in two places

**Status**: fixed (pager bullet, the `touchSession` sentence there and in `auth.schema.ts`, and the idempotency line of `docs/initial-decisions.md`; the last plan line is README work, 1.1, left to the engineer, D-247)

- `apps/web/AGENTS.md` pager bullet says icon and text on every width (5.4 shows icons only at 375 px).
- `packages/server-core/AGENTS.md` (maintenance bullet) and `auth.schema.ts` say `touchSession` rewrites `expires_at` "on every live session" and that is why there is no index; `auth.repository.ts:91` only writes when the last use is over 60 s old. The reasoning still holds but the sentence is wrong.
- `docs/initial-decisions.md` "Idempotency: pay and refund endpoints" (placement also requires it), "Guards: ownership checks" fine, and the plan's last line is still to do (1.1).

### 7.2 Minor: no test for the two behaviours this review found wrong

**Status**: fixed (each behaviour has its test: `admin-day-filters.int.test.ts`, `payments.test.tsx` and `router.test.tsx`, plus tests for everything added here, D-252)

- The UTC day filter (3.1) has no test that pins the intended zone; the lingering error toast (3.2) has none; a malformed token on the verify page (3.3) has none. Add one each once the behaviour is decided.

### 7.3 Nit: `max-lines` is 250 lines of code, and five service files sit at 258 to 286

**Status**: fixed (split along their seams into ten files, the longest 181 lines of code, D-249)

- `coupons.service.ts` 286, `customers.service.ts` 276, `coupons.repository.ts` 273, `refunds.service.ts` 262, `orders.service.ts` 258 raw lines (blank lines and comments are not counted, so lint passes); they are near the limit and the next feature in any of them trips it.

### 7.4 Nit: `D-18` keeps nine functions over 40 lines; `OrdersService.place` and `placeInTransaction` are the ones a reviewer will read first

**Status**: fixed (`place` is the orchestration and the transaction is `OrderPlacementService.commit` over one input object, D-250)

- Fine as decided; mention it in the code quality notes so the choice reads as deliberate.

### 7.5 Nit: the `any` in `data-table.tsx` (D-71) is the one `any` in the repo

**Status**: disputed (no `any` free typing exists without a cast: `never` rejects TanStack's own option and `unknown` rejects every caller, so the commented `any` stays, D-251)

- With its disable comment; acceptable.

### 7.6 Checked and clean

- Boundaries: every module imports others through `index.ts`, infrastructure never imports modules, only the roots import `admin`, no `process.env` outside config and tests; all proven by `tools/lint-tests` fixtures and the full lint run.
- Domain purity: `domain/` folders have no Nest or Drizzle imports; business rules (pricing, coupon rules, refund state and request, reorder plan, timeline, stock status, ordering refusal) are pure and unit tested.
- Transactions: audit and outbox rows inside `TransactionRunner.run`; repositories only query; services orchestrate.
- Contracts: zod once in `packages/shared`, web parses every answer with the shared schema.
- Tests: 1420 passing, the integration tests cover the scenarios the brief cares about (concurrency, idempotency, expiry with and without the job, the email pipeline with a forced failure rate, refund retry, suspension and deletion edge cases, every admin guard, paging plans). No flake seen in one run; the web tests had a known flake fixed in D-72. Playwright journeys cover the four stories end to end and CI runs them.

## Appendix: what the walk produced

Screenshots (162) and the DOM check log are in the review scratchpad used for this run, not in the repo. The two console errors seen on every screen are the expected 404 on an unknown checkout email and the 422 on a refused coupon (the browser logs any non 2xx `fetch`); one 400 per admin list page is the deliberate `?cursor=garbage` probe.
