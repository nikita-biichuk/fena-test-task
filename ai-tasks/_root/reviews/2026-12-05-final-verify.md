# /check verify: whole application · BLOCKED (one half criterion not exercised, no failures)

**Date**: 2026-12-05 · **Branch**: `feat/final-review` at `f55e4c4` · **Mode**: feature mode with the spec conformance gate, specs 0001 to 0007 plus the constraint lines added later and brief section 7.

**114 of 115 checks met, 0 not met, 1 partial, 0 blocked.** Nothing failed. The only gap is the second half of 0001 AC-5 (a saved change is *visible* after the restart): the restart itself was observed, but proving a visible change needs an edit to application code, which this run was not allowed to make. You can close it in ten seconds by hand (steps under Failures). Everything else was driven in the real app on a fresh clone, or, for `test` criteria, confirmed by a passing test.

Next: if you are happy to tick 0001 AC-5 after the manual step, this is a PASS. No `/debug` is owed.

## How it was run

- Fresh clone: `git clone -b feat/final-review <repo> /private/tmp/claude-501/verify-final`, then exactly the README: `pnpm install`, `pnpm bootstrap`, `pnpm dev`. The compose services of the real repo were already up; the clone reused them (same project name `fena-test-task`), with no port clash.
- Browser: headless Chromium through the clone's own Playwright, at 1280px light and 375px dark for the storefront, cart, checkout, order page, every account page and every admin page, plus 1280px dark (theme toggle) and 375px for the not found page.
- Evidence: screenshots in `/private/tmp/claude-501/verify-final-shots/` (99 files, cited below as `shots/<name>`), the evidence ledger, dev logs and scripts in `/private/tmp/claude-501/verify-final-logs/` (`ledger.txt`, `dev.log`, `vitest.json`, `e2e-full.log`, `build.log`). Both folders are scratch space and are not kept by the repo.
- SQL against the live schema of `fena_test_task` (`docker exec ... psql`), Mailpit API and web inbox on :8025.
- Suites on the clone: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (80 files, 941 tests, all passed), `pnpm build`, `pnpm e2e:full` (4 journeys passed in 1.8 min, expiry journey included).
- Settings: `orderExpiryMinutes` set to 1 through the admin settings page for the expiry checks and set back to 10; `emailFailureRate` set to 1 for the retry check and back to 0. Final values confirmed by SQL (`orderExpiryMinutes 10`, `emailFailureRate 0`). The order confirmation template was edited for the preview check and reset to default through the page.
- Clean up: every process started was stopped (ports 3000, 5173, 3100, 5273 free), the clone was deleted, the compose services were left running as they were found. The last pending order made during the run expired on its own (`trigger: job`) before the stack stopped, so no stock is left held.

## 0001 Project scaffold

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Fresh clone: `pnpm install --frozen-lockfile` exit 0, then AC-2 passed with no extra step. |
| AC-2 | met | On the clone: `format:check`, `lint` (ESLint, then Steiger "No problems found"), `typecheck`, `test` (941 passed), `build` all exit 0 (`chk-*.log`, `build.log`). |
| AC-3 | met | `pnpm dev` started api, worker, web. `GET /` is 404 by design: decision D in `0002-infrastructure/reviews/decisions.md` replaced it with `/api/health/*`; `GET /api/health/live` 200. Worker logged `Worker consuming queues: ...`, `lsof` showed no listening port for its PID, and it ran for about 20 minutes. Web 200 and the React app rendered (`shots/A-gb-01-storefront`). |
| AC-4 | met | After `pnpm build`: `node dist/apps/api/src/main.js` served `/api/health/live` 200; SIGTERM, exit 0 in 0.054 s. Worker: exit 0 in 0.056 s (`start-*.log`). |
| AC-5 | partial | Saving (`touch`) `packages/server-core/src/modules/settings/settings.service.ts` restarted both (`dev.log` lines 8316 to 8368: `[api] Restarting`, `[worker] Restarting`, new `Worker consuming queues` line). A visible change was not made, because application code may not be edited in this run. |
| AC-6 | met | The dedicated `GET /` test was retired by the 0002 decision; injection by class type is exercised by every integration test (all 941 tests pass, for example `payments.int.test.ts`, `orders.int.test.ts`). |
| AC-7 | met | `/` storefront layout, `/admin` admin layout with sidebar (`shots/J-admin-1280-light`), unknown path shows "Error 404, Page not found" (`shots/N-03-not-found`), shadcn buttons render, no horizontal scroll at 375 (`scrollWidth 375 = clientWidth 375`). |
| AC-8 | met | `tools/lint-tests/src/eslint-boundaries.test.ts`, 72 tests passed. |
| AC-9 | met | `steiger-fsd.test.ts`: "fails when a lower layer imports a higher one", "fails when a slice imports another slice on the same layer", passed. |
| AC-10 | met | `eslint-boundaries.test.ts`: "does not pick up the fixtures in a normal lint run", passed; `pnpm lint` clean. |
| AC-11 | met | Every Vitest workspace has tests; `apps/api/src/app.test.ts` calls `/api` through Supertest. `tools/e2e` holds Playwright journeys only, by design (its `AGENTS.md`). |
| AC-12 | met | In the clone: `git commit -m "update stuff"` rejected by commitlint (`type may not be empty`, husky commit-msg failed); `chore: update stuff` accepted; lint-staged reformatted the staged `zz-verify-staged.md` and left an unstaged sloppy file untouched. The test commit was reset. |
| AC-13 | met | `.github/workflows/ci.yml` runs on push and pull_request, `node-version-file: .nvmrc`, install, format check, lint, typecheck, test, build. `gh run list`: recent runs green, and runs `47389785213` and `47389422467` failed when a step failed. |

## 0002 Backend infrastructure

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Live: `pnpm bootstrap` migrated (9 rows in `drizzle.__drizzle_migrations`) and seeded. Test: `database-scripts.int.test.ts` "a second seed leaves every table count unchanged", "never overwrites a setting or template an admin edited", "db:reset returns everything to the seeded defaults", passed. |
| AC-2 | met | `apps/api/src/startup.test.ts` and `apps/worker/src/startup.test.ts` "exits with a non zero code and names every missing variable", passed. |
| AC-3 | met | Live: `x-request-id: 1111...5555` echoed, invalid `not valid id!` replaced with a new UUID; pay request ID `f2d3eee7...` appears on the worker's email job log line (`dev.log` lines 1114 and 1149); no raw email address in any api or worker log line. Tests: `http.int.test.ts` (AC-3), `logger-options.test.ts` redaction, passed. |
| AC-4 | met | Live: invalid email at `POST /api/checkout/customer` gave 400 `application/problem+json` with `code: VALIDATION_FAILED` and `errors: [{path: "email", ...}]`. Test: `http.int.test.ts` (AC-4) passed. |
| AC-5 | met | Live: `/api/health/live` 200, `/api/health/ready` 200 `{"postgres":"up","redis":"up"}`. Test: `health.int.test.ts` 503 cases passed. |
| AC-6 | met | Storefront shows GBP only sofa, EUR only desk, out of stock monitor, preorder laptop, lamp with 1 left, bag with no category, furniture and electronics (`shots/A-gb-01-storefront`); seed customers logged in. Test: `database-scripts.int.test.ts` "seeds products that cover every business rule". |
| AC-7 | met | Live: setting changes in the admin page took effect within seconds (pay with `emailFailureRate` 1 failed 6 s later). Test: `settings.int.test.ts` "picks up a change made in the database within 15 seconds", bounds rejections, passed. |
| AC-8 | met | Live: `UPDATE audit_logs` raised `audit_logs is append only: UPDATE is not allowed`. Test: `transactions-and-audit.int.test.ts` rollback and commit cases passed. |
| AC-9 | met | Live, by hand: with rate 1, outbox row `d59d46af` retried with backoff 5, 10, 20, 40 s (worker WARN lines attempt 1 to 5), ended `failed` with `last_error`, a `bull:email-dlq:d59d46af...` job appeared in Redis; after rate 0 and Retry it ended `sent` once. Test: `email-pipeline.int.test.ts` (AC-9) passed. |
| AC-10 | met | Live: undeclared `{{ssn}}` and missing required variables rejected (400 with field errors); the retried email kept its original rendered text although the template had been edited in between (no "Thanks for shopping" line). Test: `email-pipeline.int.test.ts` (AC-10) passed. |
| AC-11 | met | `email-pipeline.int.test.ts` (AC-11) "queues again a row stuck in queued past the timeout", `worker-queues.int.test.ts` "consumes only the listed queue", passed. |
| AC-12 | met | `pnpm test` ran the Testcontainers integration files on the clone with Docker only. |
| AC-13 | met | `pnpm --filter @fena-test-task/server-core email:test` queued row `46ac23a6`; with the dev worker running, "Test email from Fena Test Task" to `test@example.com` arrived in Mailpit (`shots/Q-01-mailpit-inbox`). |

## 0003 Auth

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | `auth.int.test.ts` (AC-1), 5 tests passed; live: the same "we've sent a link" heading for every request. |
| AC-2 | met | Live: link opened `/login/verify#token=...`, "Ready to log in", POST created cookie `fena-test-task-session` (`httpOnly true`, `sameSite Lax`, `secure false` on local dev); reusing the link showed "This link was already used" with "Request a new link" (`shots/B-05-reused-link`). Tests: 15 minute and altered token cases passed. |
| AC-3 | met | Live: `/admin/login` link logged the admin in to `/admin`. Test: `auth.int.test.ts` (AC-3) cross kind cases passed. |
| AC-4 | met | Live: after "Log out" from the account menu, the old cookie on `GET /api/orders` gave 401. Test: 7 day slide passed. |
| AC-5 | met | Live: customer routes 401 without a session, 403 for admin ("Admins cannot use customer endpoints."); admin routes 401 without a session, 403 for a customer; GB customer reading the IE order: 404. |
| AC-6 | met | Live: sixth link request for one email gave 429 `RATE_LIMITED`, `Retry-After: 898`. Test: per IP and cross instance cases passed. |
| AC-7 | met | Live: `Login link for customer (AUTH_LOG_MAGIC_LINKS): http://localhost:5173/login/verify...` in the api console. Test: `auth-log-links.int.test.ts` passed. |
| AC-8 | met | Logged out: header "Log in" link; logged in: "Account menu for Grace Thompson" with Log out; Account info read only page (`shots/B-06-account-info-1280-light`); `/account/orders` redirected to `/login?next=%2Faccount%2Forders` and back after login; `/admin/orders` to `/admin/login?next=...`; storefront hrefs `/`, `/cart`, `/login` only. |
| AC-9 | met | Live logins: GB customer (from the order page), IE customer (`/login`), seed admin (`/admin/login`). |

## 0004 Catalog and ordering

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Cards show name, description, category icon, stock badge, price incl. VAT (Oak £154.80 from £129.00, headphones £107.99 from £89.99 rounded half up); desk "No price in GBP" and monitor "Unavailable" disabled (`shots/N-05-keyboard-focus`). |
| AC-2 | met | Guest picked Ireland, reload kept "Region: Ireland, EUR" and "Prices are in EUR and include 23% VAT"; logged in header has no region button. |
| AC-3 | met | Cart survived reload ("Cart, 2 items"), increase, typed 150 capped at 24 (stock below 99), decrease disabled at 1, remove emptied it, header "Cart, empty". |
| AC-4 | met | Unknown email: 404 "No account found for this email. Use the email registered with your account."; known: `{"orderCurrency":"EUR","deliveryCountry":"IE"}` only. Test: lookup limit (AC-4) passed. |
| AC-5 | met | GB: lines £278.64 and £97.19, subtotal £347.99, discount £34.80, net £313.19, VAT £62.64, total £375.83 (hand checked, discount before VAT, half up per line). Requote notice "You were browsing prices in EUR for Ireland ... worked out again" (`shots/B-01-checkout-requote-notice`). |
| AC-6 | met | Live: `OLD25` "This coupon has expired." for GB; for the guest IE shopper it reads "does not exist" (decision D-20 hides "not assigned" from guests). Test: all five reasons (AC-6) passed. |
| AC-7 | met | Order `e5b1eb0e` pending, `expires_at = created_at + 1 min` at setting 1, `bb444760` + 10 min at 10; lamp stock 1 to 0 and `FURNITURE20` `reserved` right after placing; a client `unitPriceMinor: 1` was ignored (total 599). |
| AC-8 | met | Live: wrong fingerprint gave 409 `QUOTE_CHANGED` with a fresh quote. Test passed. |
| AC-9 | met | `orders.int.test.ts` (AC-9), 6 tests passed. |
| AC-10 | met | `orders.int.test.ts` (AC-10) passed; the UI never lets a priceless product into the cart. |
| AC-11 | met | Landed on `/orders/<id>#token=...` with countdown `09:59`; right token 200, wrong or missing token 404; owner opened it with the session. |
| AC-12 | met | My orders newest first with Paid, Expired, Refund requested badges (`shots/B-06-account-orders-1280-light`); another customer's order 404. |
| AC-13 | met | `pricing.test.ts` (GBP with GB 20%, EUR with IE 23%, discount, half up, category coupon) passed. |
| AC-14 | met | 375px: storefront, cart, checkout, order page `scrollWidth 375`; every control found by its label; keyboard Tab reached "Add to cart: Oak Coffee Table" with a visible 3px ring and Enter added it. |

## 0005 Payments and lifecycle

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Pay (success) answered in 112 ms while email was failing; `completed_orders_count` went up, coupon `consumed`, confirmation outbox row written. Test passed. |
| AC-2 | met | Pay (fail): "Payment failed: Card declined", order stayed "Awaiting payment", Pay (success) still enabled (`shots/A-gb-06-order-pay-failed`). |
| AC-3 | met | Live: no key 400 `IDEMPOTENCY_KEY_REQUIRED`; same key replay 200 with a deep equal body and one attempt row; same key other body 422 `IDEMPOTENCY_KEY_REUSED`. Test: in flight 409 and lease cases passed. |
| AC-4 | met | Paying a paid order: 409 `ORDER_ALREADY_PAID`; live index `payment_attempts_one_success_idx` UNIQUE `WHERE outcome = 'succeeded'`. |
| AC-5 | met | By hand, browser closed at 02:00:05: order `e5b1eb0e` `expired` at 02:01:04.305 (`expires_at` 02:01:04.027), audit `order.expired {"trigger":"job"}`, lamp stock back to 1, `FURNITURE20` `released`, `abandoned_orders_count` 10 to 11, no outbox row for the order. |
| AC-6 | met | `order-lifecycle.int.test.ts` (AC-6) sweeper tests passed. |
| AC-7 | met | `payments.int.test.ts` (AC-7) race tests passed. |
| AC-8 | met | Email "Your Fena Test Task order 1EC97AA7 is confirmed" with lines, quantities, discount, VAT, total, currency (`shots/A-gb-08-mailpit-confirmation`); failure case in AC-9 of 0002 above. |
| AC-9 | met | Order page left open at 375 dark: switched to "Expired" with 0 navigations (`shots/G-02-order-expired-live-375-dark`); Expired badges in My orders and admin. |
| AC-10 | met | Reorder opened checkout with "We refilled your cart from your expired order" and "Coupon WELCOME10 is applied again." (`shots/G-03-reorder-checkout-375-dark`). |
| AC-11 | met | After the guest paid, "Log in to track your orders" sent a login link to the order's email; it landed in My orders. |
| AC-12 | met | Timeline: placed, attempt 1 failed (Card declined), attempt 2 succeeded, paid, confirmation email sent, no IP or user agent shown (`shots/A-gb-07-order-paid`). |
| AC-13 | met | My payments lists both attempts, newest first (`shots/B-06-account-payments-1280-light`). |
| AC-14 | met | `payments.int.test.ts` (AC-14) passed. |
| AC-15 | met | `pnpm e2e:full`: shopper journey passed (plus account, admin and expiry journeys). |

## 0006 Refunds

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Live request on paid order `1EC97AA7` from the order page. Test: window, unpaid, duplicate, 404 and idempotency cases (13 tests) passed. |
| AC-2 | met | "Refund requested" on the order page, My orders and My refunds (`shots/C-02-order-refund-requested`, `shots/C-03-my-refunds-1280-light`). |
| AC-3 | met | Queue row: order, customer, £375.83, age (`shots/F-01-refunds-queue`). Reject button disabled until a reason is typed; rejection email "Reason: Item was used, outside our returns policy."; IE order stayed `paid`. |
| AC-4 | met | Simulate failure: "Failed, Provider unavailable (attempt 1)", no customer email; Simulate success: `refunded`, order `refunded`, stock Oak 22 to 24 and headphones 37 to 38, `WELCOME10` still `consumed`, email "Your refund for order 1EC97AA7". |
| AC-5 | met | `refunds.int.test.ts` (AC-5) sweeper test passed. |
| AC-6 | met | GB `completed_orders_count` unchanged by the refund (1 before and after). |
| AC-7 | met | Audit rows: `refund.requested` customer, `refund.approved` admin, `refund.processing` admin, `refund.failed` system, `refund.completed` system. |
| AC-8 | met | My refund requests at 375 dark, no horizontal scroll (`shots/C-04-account-refunds-375-dark`). |

## 0007 Admin panel

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | Dashboard 7 days: 2 paid, 12 expired, 1 refunded, conversion 20% (3 of 15), refund rate 33.3%, GBP £5.99 (paid £381.82 minus £375.83), EUR €392.35, matched by SQL (`shots/J-admin-1280-light`). |
| AC-2 | met | Search by IE email then status Paid gave only `BC40F3BC`; detail shows lines, totals, attempts, refund and timeline (`shots/R-01-admin-order-detail`). |
| AC-3 | met | Transactions page rendered (`shots/J-admin-transactions-1280-light`). Test passed. |
| AC-4 | met | Failed emails page listed the ECC2BD05 confirmation with "Simulated email failure", Retry sent it, page empty after (`shots/L-01-failed-emails`, `shots/L-03-failed-emails-empty`). |
| AC-5 | met | 61 minutes rejected with "Too big: expected number to be <=60"; changes audited `{"orderExpiryMinutes":{"from":10,"to":1}}`; order placed at 1 kept its own 1 minute window. |
| AC-6 | met | Undeclared and missing variables block Save with field messages; live preview showed the edit and printed `<script>` as text (0 script elements); save audited with before and after; Reset to default restored the text (`shots/K-03-template-live-preview`, `shots/P-02-template-reset-375-dark`). |
| AC-7 | met | Changing the GB customer's country with a pending order: 409 `CUSTOMER_HAS_PENDING_ORDER`. |
| AC-8 | met | Product edit dialog: "1 unit is held by pending orders" for the bag (`shots/R-03-product-edit`). Test passed. |
| AC-9 | met | `admin-catalog.int.test.ts` (AC-9), 44 tests passed. |
| AC-10 | met | Audit log paged and opened rows (`shots/M-01-audit-page2`). Test passed. |
| AC-11 | met | `/api/admin/queues`: admin 200 "Fena Test Task queues" (`shots/J-bullboard-admin`), customer 403, visitor 401. |
| AC-12 | met | Admin routes 401 and 403 as above; all 11 admin pages at 375 dark have `scrollWidth 375`, tables scroll inside their card; keyboard Tab reached Next on the audit log and Enter paged, Enter in the search box searched. |

## Constraint lines added later

| Constraint | Verdict | Evidence |
|---|---|---|
| Cursor paging everywhere | met | `GET /api/orders?limit=3` gives `{items, nextCursor, prevCursor}`, page 2 has both cursors; bad cursor, a cursor reused with another filter, and a My orders cursor on the admin list each 400 `INVALID_CURSOR`; limit 0 and 101 400; UI Next, Next, Previous, Previous returned to the same first row with Previous disabled; a bad cursor in the URL shows "Back to the first page" (`shots/M-03-audit-bad-cursor`). |
| General rate limit | met | 301st read in a minute on one session 429 `Retry-After: 59`; health still 200 and another session still 200 meanwhile; admin writes hit 429 after 60 in the window (`Retry-After: 7`). |
| Name `fena-test-task` | met | Compose project and containers `fena-test-task-*`, cookie `fena-test-task-session`, problem types `urn:fena-test-task:problem:*`, packages `@fena-test-task/*`, database and user `fena_test_task`. |
| Hidden admin login | met | No `/admin` link on the storefront; `/admin/login` works when typed (`shots/D-00-admin-login-hidden-url`). |
| Pointer cursor | met | Every enabled button and link on `/`, `/cart`, `/checkout`, `/login` and `/admin/orders` computes `cursor: pointer` (0 exceptions); disabled buttons show `not-allowed`. |
| Light and dark themes | met | Default follows the system (`prefers-color-scheme` dark gave the `dark` class); header toggle Light, Dark, System; Dark stored as `"dark"` and kept after reload (`shots/N-01-storefront-dark-toggle-1280`). |
| Theme tokens only | met | Enforced by the lint "import and color rules" suite, which passed, and `pnpm lint` is clean. |
| Every route under `/api` | met | `GET /` 404, `app.test.ts` "does not serve anything outside /api". |

## Brief section 7

| Requirement | Verdict | Evidence |
|---|---|---|
| 7.1 Browse and order several products in several quantities | met | GB order: 2 tables and headphones; IE order: 2 headphones and a table. |
| 7.1 Email required | met | Checkout asks for the email first. |
| 7.1 Unknown email cannot order | met | 404 "No account found ..." |
| 7.1 Eligible coupon | met | `WELCOME10` (GB), `ELECTRO15` on electronics only (IE), `FURNITURE20`. |
| 7.1 UK and Ireland only | met | Region picker and customers limited to GB and IE. |
| 7.1 Standard VAT of the delivery country | met | 20% GB, 23% IE in quote, order and email. |
| 7.1 Review products, quantities, discounts, taxes, total | met | Checkout and order page breakdown. |
| 7.2 Simulate success and failure | met | Pay (fail) then Pay (success), GB and IE. |
| 7.2 Unpaid for 10 minutes becomes expired | met | `expires_at - created_at = 00:10:00` at the default; expiry observed at 1 minute. |
| 7.2 Expiry without the browser | met | Browser closed, order expired by the worker job at its deadline (SQL). |
| 7.2 No real provider | met | Mock provider, reference `mock_<order id>`. |
| 7.3 Confirmation email with details | met | Mailpit message with lines and totals. |
| 7.3 Email does not delay payment | met | Pay answered in 112 ms while email kept failing. |
| 7.3 Email failure does not affect payment | met | Order stayed `paid` through 5 failed attempts. |
| 7.3 Temporary failures handled without loss | met | Retries with backoff, DLQ, failed row kept in Postgres, admin Retry sent it. |
| 7.3 Delivery simulated locally | met | Mailpit. |
| 7.4 Full refund of a paid order | met | Request, approve, simulate, `refunded`. |
| 7.4 Refund simulated | met | Worker job with the admin's simulated outcome. |
| 7.4 No partial refunds | met | Amount is always the stored total (£375.83). |
| 7.5 List previous orders | met | My orders, admin orders. |
| 7.5 Order details | met | Order page, admin detail. |
| 7.5 Current order and payment status | met | Badges, timeline, live updates. |
| 7.5 Available actions | met | Pay, Reorder, Request a refund, admin approve, reject, simulate, retry. |

## Failures

None. No criterion is not met and no runtime error was seen in the flows.

Owed (partial):
- 0001 AC-5, the "change is visible" half. To close it by hand: with `pnpm dev` running, change the text of a log line in `packages/server-core` (for example the `Worker consuming queues` message), save, see both `[api] Restarting` and `[worker] Restarting` and the new text in the worker start line, then undo the edit.

Worth a look in `/check review` (not failures):
- During `pnpm test` on the fresh clone, the running `pnpm dev` api and worker restarted several times although no source file changed (macOS `fs.watch` events), and one browser request hit a Vite proxy 502 `ECONNREFUSED` on `/api/checkout/customer` during a restart (`dev.log` line 1566). Dev only.
- The default order confirmation text reads "Discount: 34.80 (coupon WELCOME10) GBP": the currency lands after the coupon note.
- The template editor's live preview is a POST, so typing in it spends the admin's 60 writes a minute (20 preview calls seen in this run). A long editing session could hit 429.
- The light theme focus ring is a 3px ring at 50% of a light grey; visible next to dark buttons, but faint on white. Worth a contrast check.
- The browser console warns "No `HydrateFallback` element provided" (seen in the e2e web log).

## Setup friction on the fresh clone

- No blocker: `pnpm install`, `pnpm bootstrap`, `pnpm dev` worked first time, in about 7 s, 8 s and 10 s.
- A second checkout is not isolated: the compose project name is fixed (`name: fena-test-task`), so the clone reused the original repo's containers and volumes, and its `pnpm bootstrap` migrated and seeded the same `fena_test_task` database the original uses (no port clash, but the two share data, Redis queues and the Mailpit inbox). Worth one line in the README.
- `pnpm install` prints "Ignored build scripts: cpu-features, msgpackr-extract, protobufjs, ssh2. Run pnpm approve-builds"; nothing broke, but a newcomer may think a step was missed.
- `pnpm build` and the e2e stack delete and rewrite `apps/api/dist` and `apps/worker/dist`, which `pnpm dev` runs from; this run stopped dev before building, so it was not observed, only read from `scripts/backend.mjs`.

## Scope and status updates

No scope folder (`ai-tasks/scope/`) and no `verify.md` exist, so nothing was ticked. Spec statuses were left as they are (all already `Accepted`).
