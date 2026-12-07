# tools/e2e

## Overview

Playwright journeys in a real browser against the whole stack, played one after another (one worker), so a person can also watch them with `pnpm e2e:headed`. They use only the real pages: the one thing they call is Mailpit's read API, to take a magic link or to see an email arrive. They are not a Vitest project and `pnpm test` never runs them.

| Journey (`tests/`)              | Covers                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shopper-journey.e2e.ts`        | browse, region GB to IE and back (prices change), two products and a quantity, cart, checkout with a seed email, `WELCOME10`, price breakdown, place order and countdown, Pay (fail) stays payable, Pay (success), confirmation email in Mailpit with the total                                                                                                                                                                         |
| `account-refund-journey.e2e.ts` | paid order, "Log in to track your orders", magic link from Mailpit, My orders, My payments (through the account nav), open the order, request a refund, "Refund requested", My refunds, then Overview (greeting, latest order), and Settings (email read only with the support mailto link in the footer, the header currency switch to euros and back after its confirm, a name saved and put back, since the seed customer is shared) |
| `admin-journey.e2e.ts`          | `/admin/login` by URL, magic link, dashboard, refunds queue approve then simulate success to refunded, order shows Refunded, refund email, orders list Next, Previous, Last, First and the page size, the order's "Customer's other orders" link and the customers More menu to the refunds of that customer (filter chips), audit log refund rows, dark theme and back, create a product with a picked icon and see it in the shop     |
| `support-ticket-journey.e2e.ts` | a guest sends a message with the floating Contact support button, the confirmation in Mailpit (the ticket number, none of the sender's words), the admin sees the open count in the nav, opens the ticket (plain text, "email not verified", the `mailto:` reply link), closes it and finds it under Closed                                                                                                                             |
| `expiry-journey.e2e.ts`         | `@slow`: admin sets `orderExpiryMinutes` to 1 (and puts it back), a shopper's order expires by itself, Reorder prefills checkout                                                                                                                                                                                                                                                                                                        |

## Key files

| File                    | Owns                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `playwright.config.ts`  | projects `headless` and `headed` (slowMo 400 ms, 300 s test timeout), one worker, list and HTML reporters, and the `webServer` that starts the stack                                 |
| `src/stack.mjs`         | pnpm infra:up, a database of its own (reset, seeded, then `src/filler-orders.sql`), build and start api and worker, then Vite                                                        |
| `src/stack-env.mjs`     | the env of the stack: the values of the four `.env.example` files (api, worker, web, server-core; never a `.env`) with its own database, Redis db and ports                          |
| `src/filler-orders.sql` | 24 older orders (a third paid, the rest expired) of the Irish seed customer, so the admin orders list has a second page and the dashboard has numbers; no journey uses that customer |
| `support/fixtures.ts`   | `test` with `mailpit`, `beat` (a pause that only happens headed), `newContext` (a second browser context, closed after the test) and the auto `rateLimitGuard`                       |
| `support/mailpit.ts`    | read only Mailpit client: `waitFor` a message by recipient and subject, `knownIds`, `loginLinkOf`                                                                                    |
| `support/shop.ts`       | UI helpers: add to cart, check out, place order, pay, `buyAndPay` (set up a paid order), customer and admin login through Mailpit, request a refund                                  |
| `tests/*.e2e.ts`        | the journeys (files end in `.e2e.ts` so Vitest never picks them up; `support/` files do not, so Playwright never runs them as tests)                                                 |

## Commands

```bash
pnpm e2e                                  # headless, CI: every journey except @slow (about 40 s); starts everything it needs (Docker must be running)
pnpm e2e:full                             # headless, every journey including the expiry one (about 2 minutes)
pnpm e2e:headed                           # visible window, every journey one after another, slowMo 400 ms and a pause on each result (about 3 minutes)
pnpm e2e:ui                               # Playwright UI mode on the headless project: pick a journey, step through its named steps
pnpm --filter @fena-test-task/e2e exec playwright install chromium   # once, installs the browser
pnpm --filter @fena-test-task/e2e exec playwright show-report        # the HTML report of the last run (steps by name)
```

## Conventions

- The run owns the `fena_test_task_e2e` database (reset to the seed on every start), Redis database 14, api port 3100 and web port 5273, so it never touches `pnpm dev` or its data. Locally an already running stack on those ports is reused, and a reused stack is not reset (stock drops, refunds and orders pile up; an old open refund can push a new one off the first page of the refunds queue), so stop it to start clean. The run shares the dev Mailpit inbox (:8025, override with `MAILPIT_URL`) and the compose Postgres and Redis.
- Each journey is independent: it brings its own data through the UI (`buyAndPay`) and finds its rows by the 8 character order number, never by position, so the journeys run in any order. The inbox is shared with `pnpm dev` and earlier runs, so a login wait ignores the messages that existed before the link was requested (`knownIds`) and an order email is matched by its order number.
- The only journey that changes shared state is the expiry one (`orderExpiryMinutes`); it restores the value in a `finally`. It uses a second context for the admin, so the shopper stays a guest.
- Select by role and label, like a user would (a shadcn Select opens by clicking its label with `getByLabel`, and its rows are `getByRole('option')`); the few `xpath` uses read the value next to a `dt` (`readTotal`). Seed data comes from `pnpm db:seed` (`seed-customer-gb@example.com`, `seed-admin@example.com`, `Oak Coffee Table`, `WELCOME10`). Name each phase with `test.step`: the report and UI mode read like a story. Use `beat(page)` (never `waitForTimeout`) for a pause for the watcher.
- Rate limit: the api runs with the real general rate limit (300 reads and 60 writes a minute per client, `packages/server-core/AGENTS.md`); nothing is raised, because it is code, not config. The auto fixture `rateLimitGuard` fails any test that sees a 429 and adds an `api requests` annotation (reads and writes sent) to the report; today the busiest journey (admin) sends about 230 reads and 15 writes in about 13 s. If a journey ever gets close, split or pace it first. If that is not enough, each journey can be given its own address: set `TRUST_PROXY=1` in `stack-env.mjs` and `extraHTTPHeaders: { 'X-Forwarded-For': '<unique ip>' }` on its context (the page sends it on every api request).
- `@slow` (a Playwright tag, `{ tag: '@slow' }`) marks a journey that waits on the clock. `pnpm e2e` runs with `--grep-invert @slow`, `e2e:full`, `e2e:headed` and `e2e:ui` run it. CI runs `pnpm e2e`.
- Playwright stops the stack with SIGTERM (`gracefulShutdown`), so the servers do not stay behind.

## Gotchas

- Vite runs with `--bypass-lock`, so the stack starts while `pnpm dev` is running (Vite otherwise allows one dev server per project).
- The first run builds the api and the worker and pulls the compose images, so allow a few minutes.
- The web app calls the api at `VITE_API_URL` (`stack-env.mjs` sets it to the stack's api port).
- Short feedback (saved, retried, a failed payment) is a Sonner toast: find it inside `getByRole('region', { name: /Notifications/ })`, not by `alert`. Payment received is not a toast (the page shows it), so `getByText` on page text never meets two matches. The settings form starts again from the stored values after a save; the expiry journey checks "Nothing to save." and a reload.
- The header has Account and Orders links and the account nav has Overview and Orders links, so a name can match twice: scope with `page.getByRole('navigation', { name: 'Account' })` to use the nav. The profile menu only has Settings and Log out on a wide screen. The seed customer is shared by every journey, so a journey that changes its name or currency puts it back.
- The admin orders list shows 20 rows a page by default (the journey also sets 10), which is why `filler-orders.sql` exists.
- Headed runs open a second window for the Mailpit page and for the expiry journey's admin; they close by themselves.

_Drafted by /develop from the spec 0005 build, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
