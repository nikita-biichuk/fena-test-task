### D-1 Where the new code lives
Chosen: two new modules, `idempotency` (a generic key store, no HTTP) and `payments` (attempts, the provider seam, the pay and My payments routes). The payment status changes themselves (paid, expired, locking for payment, the expiry sweep) live in the `orders` module as `OrderLifecycleService`, inside a small `OrderLifecycleModule` that needs no Redis, HTTP or auth, so the api (paying) and the worker (expiring) both load it. `OrdersJobsModule` is the worker only submodule with the expiry processors. `ApiModule` now also loads `QueueModule`, because placing an order adds the delayed job.
Alternative: put payments and expiry into `orders`, or put the expiry into `payments`.
Why: the order status is owned by orders, a module may not touch another module's tables, and refunds (spec 6) will want the same idempotency store. The worker must not load controllers or the Redis client.
By: develop

### D-2 Pay locks the order row first, and refuses an order past its deadline
Chosen: the pay transaction runs `SELECT ... FOR UPDATE` on the order row before anything else and keeps it through the provider call. Expiry is a guarded `UPDATE ... WHERE payment_status = 'pending' AND expires_at <= clock_timestamp()` (database clock, read at the moment of the update), so it waits for the payment, then finds the order paid and changes nothing. Pay checks the deadline right after taking the lock, by the same database clock: if the locked pending order is past `expires_at`, pay expires it right there through the same guarded path as the job (stock, coupon, counter and audit once, `trigger: payment`) and answers 409 `ORDER_EXPIRED`. The expiry has to commit, so the work returns a stored 409 response instead of throwing (a throw would roll the expiry back); `pay` turns it into the error, and a repeat of the key gets the same 409. A payment that took the lock before the deadline still wins the race, exactly as AC-7 wants. Lock order for any flow that touches an existing order: the order row, then products in ascending ID order, then the coupon redemption, then the customer. The coupon row itself is not locked on release, because giving a redemption back only frees capacity.
Alternative: accept pay until the expiry lands (the first version, an unbounded window that depends on the worker).
Why: the brief says an order unpaid for 10 minutes must become expired, so a payment must not win after the deadline, however late the worker is. The review (r1) overturned the first choice; checking the deadline after the lock keeps both sides of the race: a payment that holds the lock before the deadline wins, one that starts after it is refused.
By: develop, changed by review r1 (owner's choice)

### D-3 Pay contract
Chosen: `POST /api/orders/:id/pay` with an `Idempotency-Key` header and body `{ simulate: "success" | "failure" }`. A decline is a normal answer: 200 with `{ outcome: "failed", reason, order }`, so a repeat of the key replays it. Failure reasons come from a fixed list (`card_declined`, `insufficient_funds`, `expired_card`, `processing_error`) and the mock rotates through them by attempt number, so tests and demos see different ones. The token and session rules are the same as reading the order: owner or private link holder, else 404 (an admin cannot pay).
Alternative: answer a decline with 402.
Why: the order stays payable, the attempt row is stored, and one response shape keeps the idempotent replay simple.
By: develop

### D-4 Idempotency keys
Chosen: a Postgres table `idempotency_keys`, unique on endpoint, order and key. The claim is one `INSERT ... ON CONFLICT DO UPDATE ... WHERE` that commits before any work: a new key is taken, an expired one (24 hours, any body) or one whose lease ran out (60 seconds, the first request never finished) is taken over only when the body is the same, anything else is left alone, so the same key with another body is a 422 whatever the lease state. A holder that is still running makes a duplicate get 409 `REQUEST_IN_PROGRESS`; the same key with another body gets 422 `IDEMPOTENCY_KEY_REUSED` (checked first); a completed key replays its stored response with `Idempotent-Replayed: true`. The response is stored in the same transaction as the payment, guarded by a lease token, so a stored response always describes a committed payment, and a request that lost its lease rolls back and answers 409 `REQUEST_IN_PROGRESS` (tested: the takeover wins and exactly one payment exists). `execute` throws when called inside a transaction, since the claim must commit first. A pay that found the order past its deadline stores its 409 (see D-2); other errors are still not stored. A request that throws releases its claim (the key runs again), so errors are not stored. The sweeper deletes keys older than 24 hours. Order of checks: key header, who may pay (404), the rate limit, then the claim.
Alternative: store keys in Redis, or store error responses too.
Why: Postgres survives restarts and works across instances, as the spec decided. Not storing errors keeps the rule simple ("a key whose first request never finished runs again"), and a repeated 409 is recomputed to the same answer anyway. Checking access first stops a stranger from using up keys or the rate limit of someone else's order.
By: develop, changed by review r1

### D-5 The expiry job and the sweeper
Chosen: after the order's transaction commits, `OrderExpiryScheduler` adds a delayed job to the `order-expiry` queue with `jobId` equal to the order ID, delay equal to `expires_at` minus the database clock plus 250 ms (both times from Postgres, so a wrong app clock cannot move the deadline), 5 attempts with exponential backoff. Adding is raced against a 2 second timeout and a failure is only logged, so Redis being down never blocks or fails an order. The handler calls `expire(orderId, 'job')`, which is idempotent. When the database says the order is not due yet (the worker's clock runs ahead of the producer's, since BullMQ stamps the job with the api's clock and promotes it on the worker's), `expire` answers `not_due` with the remaining milliseconds and the processor moves the job back to delayed for that time (plus the margin) with `moveToDelayed` and `DelayedError`, instead of dropping it. The `expiry-sweeper` queue runs a repeatable job every 60 seconds (a job scheduler with a fixed ID, like the outbox relay) that expires up to 200 overdue pending orders one by one and deletes expired idempotency keys. Both queues are consumer queues, so `WORKER_QUEUES=all` includes them.
Alternative: a sweeper alone every few seconds.
Why: the spec decided on both. The margin and the timeout are the smallest safe additions.
By: develop, changed by review r1

### D-6 Expiry details
Chosen: expiry runs in one transaction: the guarded update, then stock back (locking products in ascending ID order first), the redemption `released`, `abandonedOrdersCount` plus 1, and an `order.expired` audit row by the system actor with `trigger` set to `job` or `sweeper`. No email. Pay success runs in one transaction: attempt row, `order.paid` guarded update, redemption `consumed`, `completedOrdersCount` plus 1, audit rows and the confirmation outbox row. The order is paid by the order owner or, for a private link, an anonymous actor.
Alternative: none worth listing.
Why: follows the business rules in `docs/initial-decisions.md`.
By: develop

### D-7 The timeline
Chosen: `GET /api/orders/:id/timeline` (same access as the order) reads the order's audit rows (`order.created`, `payment.attempt_succeeded`, `payment.attempt_failed`, `order.paid`, `order.expired`, and `notification.email_sent` whose new `emailType` metadata is `order_confirmation`) and builds each entry from a whitelist: time, kind, label, and for attempts the outcome and a failure reason code. The shared schema is `strictObject`, so adding a field fails validation. Failed email attempts never show. Added audit actions: `order.paid`, `order.expired`, `payment.attempt_succeeded`, `payment.attempt_failed`, plus metadata keys `reason`, `trigger`, `emailType` and `currency`. `EmailDeliveryService` now writes `emailType` into the `notification.email_sent` row.
Alternative: a separate events table.
Why: the spec says the timeline comes from audit rows, and the whitelist keeps IPs, user agents, request IDs and error text out by construction.
By: develop

### D-8 Reorder
Chosen: `POST /api/orders/:id/reorder` places nothing. For an expired order (owner or private link holder; any other status is 409 `ORDER_NOT_EXPIRED`) it answers the cart to fill: lines that can still be bought in the customer's current currency, a product that is gone, unpriced or out of stock is left out, a quantity above the stock or the per line limit is cut to what is allowed, the coupon is checked again with the same rules as checkout and kept only if eligible, and a list of `changes` to tell the customer. The browser replaces its cart with `items` and opens checkout with the answer in the router state, where a notice lists the changes, a guest's email is pre filled and the coupon goes into the normal quote. Checkout always quotes fresh and the customer places the order the normal way.
Alternative: create the new order on the server.
Why: the spec says reorder goes through checkout so the customer sees a fresh quote before placing. Reducing a quantity instead of dropping the line keeps what can still be sold.
By: develop

### D-9 Confirmation email wording
Chosen: the variables are plain two decimal amounts plus a separate `currency`, one text line per order line (`2 x Name: 216.00 GBP incl. VAT`), and the discount names the coupon. The default template of `order_confirmation` now also lists subtotal, discount and VAT above the total. Templates are inserted only when missing, so migration `0005_upgrade_confirmation_template.sql` moves `order_confirmation` to the new default only where its stored body still equals the previous default exactly. An admin's edit is never touched, and a fresh database is not affected (tested).
Alternative: leave older databases on the old text until a reset.
Why: AC-8 needs the discount and VAT in the email on any database, and the exact match makes the upgrade safe for edited templates.
By: develop, changed by review r1

### D-10 Pay rate limit
Chosen: 10 requests per order per minute, a fixed window in Redis through `RateLimiter`, counted after the access check (so strangers cannot use up an order's budget) and before the idempotency claim (so replays count too). Over the limit is 429 `RATE_LIMITED` with `Retry-After`.
Alternative: `@Throttle` on the route.
Why: the limit is per order, a value in the URL, which the route decorators cannot express.
By: develop

### D-11 Tables
Chosen: `payment_attempts` (order and customer as plain IDs, amount and currency snapshot, outcome, failure reason set exactly when failed, provider and its reference, a partial unique index so an order has at most one `succeeded` attempt) and `idempotency_keys`. A partial index on pending orders by `expires_at` serves the sweeper. Migration `0004_payments_and_lifecycle.sql`, applied and checked by the integration tests and the Playwright run.
Alternative: store attempts inside the orders table.
Why: the spec says each attempt is its own row, and the database must enforce one success.
By: develop

### D-12 Web structure and polling
Chosen: `entities/payment` (My payments reads and the outcome badge), `pages/my-payments` at `/account/payments` (in the account menu), `OrderTimeline` and the timeline query in `entities/order`, and pay, reorder and "track your orders" parts inside `pages/order-detail` (each used by that page only). The login link request moved from `pages/login` to a new `features/request-login-link`, because two pages now use it. The order page reads a pending order every 5 seconds, every second once the countdown is at zero, and reads the timeline every 4 seconds until it ends in an expiry or a sent confirmation. The pay mutation sends a random idempotency key per attempt, and keeps the key only when the request got no answer, so pressing the same button again is a retry and never a second payment. `crypto.randomUUID` is used for it.
Alternative: server sent events.
Why: the spec decided on polling; the structure follows `apps/web/AGENTS.md` and Steiger.
By: develop

### D-13 Visual direction
Chosen: the existing neutral shadcn theme and tokens only, no new colors. The payment card shows the countdown, a short demo note and two large buttons (Pay (success) filled, Pay (fail) outlined), a destructive alert with the reason after a failed attempt, a receipt note with a guest only "Log in to track your orders" block after paying, and an expired block with Reorder. An Activity card shows the timeline. My payments copies the My orders list style. Checked in a browser at 1200 px and 375 px with no horizontal scroll.
Alternative: a separate pay page.
Why: matches the shipped pages; the brief says visual design is not a priority.
By: develop

### D-14 Playwright (AC-15)
Chosen: a new workspace `tools/e2e` (`@fena-test-task/e2e`) with `@playwright/test` 1.65.2 pinned, one journey in `tests/checkout-journey.e2e.ts`, and `pnpm e2e` (headless) and `pnpm e2e:headed` (visible window, `slowMo` 400 ms) from the root. The config's `webServer` runs `src/stack.mjs`, which starts the compose services, creates and resets a database of its own (`fena_e2e`, Redis database 14), builds and starts the api (port 3100) and the worker, waits for readiness, then starts Vite on port 5273. Its own database and ports mean a run never touches the data or servers of `pnpm dev`, and the data is always the same seed. The vite proxy target reads `API_PROXY_TARGET` (default unchanged). The root Vitest config lists `tools/lint-tests` instead of `tools/*`, so `pnpm test` never sees the e2e files, which end in `.e2e.ts`. The stack shuts down with SIGTERM (Playwright's default is SIGKILL, which left servers running).
Alternative: document a command to run first and test against `pnpm dev` and the dev database.
Why: one command that works from a fresh clone, and a deterministic database.
By: develop

### D-15 CI runs the journey in its own job
Chosen: a second job `e2e` in `.github/workflows/ci.yml`: install, `playwright install --with-deps chromium`, `pnpm e2e` (compose services come from the stack script, `retries: 1` in CI), and the report is uploaded on failure. The five checks of the `check` job are unchanged. I could only run the same steps locally, not on GitHub, so the job is an untested YAML on the real runner.
Alternative: keep it local only.
Why: the spec lists the journey as a test, and a separate job keeps the fast checks fast and shows browser trouble separately. If it proves slow or flaky, delete the job; nothing else depends on it.
By: develop

### D-16 Small shared additions
Chosen: `orderReference` (the 8 character order number) moved into `@fena-test-task/shared` so emails and the web app show the same number, plus `formatMinorAmount` for plain amounts in emails. New shared contracts live in `payment.ts`.
Alternative: copy the helper into the server.
Why: contracts and helpers are defined once.
By: develop

### D-17 Small fixes from review r1
Chosen: a request that lost its idempotency lease answers 409 `REQUEST_IN_PROGRESS` (the existing code, so the client can retry) instead of a code-less 409; `IdempotencyService.execute` throws when called inside a transaction; the unused logger in `PaymentsService` is gone; the root Vitest `projects` list uses `tools/*` with `!tools/e2e` instead of naming `tools/lint-tests`; the payments integration test's worker consumes only `email` and `outbox-relay` (no expiry consumer or sweeper that could expire an order under a test); `tools/e2e/AGENTS.md` says a reused stack is not reset and that the run shares the dev Mailpit.
Alternative: leave these as they were.
Why: each is a small, clearly right fix with no new behavior beyond the stable error code.
By: develop, review r1

### D-18 The pay rate limit is charged inside the idempotent work
Chosen: `PaymentsService.pay` checks access (404), claims the idempotency key, and only then consumes one of the 10 tokens per order per minute inside the work. A replay of a stored response or a duplicate in flight (409) costs no token; a refused request (429) frees its key. The My payments list pages by `page` (spec 4 D-22).
Alternative: Looking the key up first and skipping the limit for a replay.
Why: A flaky network retries with the same key; the retries cost the server nothing, so they must not use up the budget that exists to stop a flood of new attempts.
By: develop (whole app review fix)
