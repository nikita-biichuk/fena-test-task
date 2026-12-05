# fena-test-task

A pnpm monorepo for a modular monolith: an HTTP API, a background worker and a React web app.

```
apps/api            NestJS HTTP shell (bootstrap only)
apps/worker         NestJS application context, no HTTP port (bootstrap only)
apps/web            React, Vite, Tailwind, shadcn/ui, Feature-Sliced Design
packages/server-core  every backend module, shared by api and worker
packages/shared     zod schemas and helpers used by frontend and backend
tools/lint-tests    tests that prove the import and FSD rules fire
tools/e2e           the Playwright journeys (shopper, account and refund, admin, expiry)
```

Internal packages are consumed as TypeScript source. The backend apps compile them with SWC into
their own `dist`, so there is no build order between packages.

## Requirements

Node 24 (see `.nvmrc`) and pnpm 10 (`corepack enable` picks the pinned version). Docker runs Postgres, Redis and Mailpit locally and is also what the integration tests use (Testcontainers).

## Setup

```bash
pnpm install        # install everything and set up the git hooks
pnpm bootstrap      # copy every .env.example to .env, start Postgres, Redis and Mailpit, migrate, seed
pnpm dev            # api on :3000, worker, web on :5173
```

Use `pnpm bootstrap`, not `pnpm setup`: `pnpm setup` is a built-in pnpm command that edits your shell profile, so the script is named `bootstrap`.

Each process has its own env file beside it: `apps/api/.env.example`, `apps/worker/.env.example`, `apps/web/.env.example` and `packages/server-core/.env.example` (the database scripts). `pnpm setup:env` copies each to `.env` only when that `.env` does not exist yet, so it is safe to run again. A leftover `.env` in the repo root from before is no longer read and can be deleted.

## Commands

| Command           | What it does                                                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`    | Install everything and set up the git hooks                                                                                                                    |
| `pnpm bootstrap`  | `setup:env`, then `infra:up`, `db:migrate` and `db:seed`                                                                                                       |
| `pnpm setup:env`  | Copy each `.env.example` to `.env` beside it, only where that `.env` is missing                                                                                |
| `pnpm infra:up`   | Start Postgres, Redis and Mailpit and wait until healthy (inbox on http://localhost:8025)                                                                      |
| `pnpm infra:down` | Stop them; the data is kept                                                                                                                                    |
| `pnpm infra:logs` | Follow their logs                                                                                                                                              |
| `pnpm db:migrate` | Apply the SQL migrations (run `pnpm setup:env` first)                                                                                                          |
| `pnpm db:seed`    | Seed the admin, customers, coupons, products, settings and email templates (safe to repeat)                                                                    |
| `pnpm db:reset`   | Drop everything, migrate and seed again                                                                                                                        |
| `pnpm dev`        | Start api (port 3000), worker and web (port 5173); backend restarts on edits                                                                                   |
| `pnpm build`      | Build api, worker and web                                                                                                                                      |
| `pnpm test`       | Run every Vitest project                                                                                                                                       |
| `pnpm e2e`        | The journeys in a headless browser, without the slow one (starts compose, its own database, api, worker, web)                                                  |
| `pnpm e2e:full`   | Every journey headless, including the expiry one that waits a minute (`@slow`)                                                                                 |
| `pnpm e2e:headed` | Every journey in a visible window, one after another, slowed down so you can watch (`pnpm --filter @fena-test-task/e2e exec playwright install chromium` once) |
| `pnpm e2e:ui`     | Playwright's UI mode: pick a journey, step through it with snapshots and the step list                                                                         |
| `pnpm lint`       | ESLint (with import boundaries) and Steiger (FSD)                                                                                                              |
| `pnpm typecheck`  | Type check every workspace                                                                                                                                     |
| `pnpm format`     | Format with Prettier (`pnpm format:check` only checks)                                                                                                         |

After the rename from `fena` to `fena-test-task`, run `docker compose -p fena down` once to stop the old containers (volumes are kept, remove them with `-v` if you do not need the old data), then `pnpm bootstrap`. The database, its user and the volumes are new and empty.

Finer scripts live in the workspace that owns them, for example `pnpm --filter @fena-test-task/server-core db:seed:products`, `db:generate` and `email:test`, or `pnpm --filter @fena-test-task/web lint:fsd` (listed in each workspace's `AGENTS.md`).

Run a built backend app with `pnpm --filter @fena-test-task/api start` or `@fena-test-task/worker` (each reads the `.env` of its own folder).

## How to watch the app

`pnpm e2e:headed` opens a real browser window and plays the whole app for you, end to end, with every action slowed down (400 ms) and a short pause on each result. It needs Docker running and the browser installed once (`pnpm --filter @fena-test-task/e2e exec playwright install chromium`). It starts its own stack (database `fena_test_task_e2e`, api on :3100, web on :5273), so it does not touch `pnpm dev`, and takes about three minutes. Everything is done through the real pages; the only API calls are reads of Mailpit (the inbox on http://localhost:8025) to take a login link or to see an email arrive, and each journey also opens the confirmation email in Mailpit's own page.

| Journey (file in `tools/e2e/tests`)           | What you see                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shopper (`shopper-journey`)                   | Browse in pounds, switch the region to Ireland (euro prices and VAT, the UK sofa has no euro price) and back, add the coffee table and headphones, set two tables in the cart, check out with a seed customer's email, apply `WELCOME10`, read the price breakdown, place the order and see the countdown, Pay (fail) and the order stays payable, Pay (success) and it is Paid, then the confirmation email in Mailpit with the same total |
| Account and refund (`account-refund-journey`) | From a paid order, "Log in to track your orders", the magic link from Mailpit, confirm, My orders and My payments, open the order, request a full refund and see "Refund requested" (also under My refunds)                                                                                                                                                                                                                                 |
| Admin (`admin-journey`)                       | Open `/admin/login` by URL (the storefront has no link), the magic link from Mailpit, the dashboard numbers, approve a refund in the queue, simulate success and watch it end refunded, the order reads Refunded and the refund email reaches the customer, the orders list with Next and Previous, the audit log's refund entries, dark theme and back                                                                                     |
| Expiry (`expiry-journey`, tagged `@slow`)     | As admin set the minutes to pay to 1, place an order as a shopper and watch it expire on its own (about a minute), then Reorder and see checkout prefilled; the setting is put back at the end                                                                                                                                                                                                                                              |

Other ways to run them: `pnpm e2e` (headless, what CI runs, about 40 seconds, skips the expiry journey), `pnpm e2e:full` (headless with the expiry journey, about two minutes) and `pnpm e2e:ui` (Playwright's UI mode). The HTML report (`tools/e2e/playwright-report`, `pnpm --filter @fena-test-task/e2e exec playwright show-report`) lists every journey as named steps.

## Rules that are enforced

- Modules in `packages/server-core/src/modules/*` import each other only through `index.ts`.
- `packages/server-core` and `packages/shared` never import from `apps/`; `shared` imports nothing else.
- Backend apps import `@fena-test-task/server-core` and `@fena-test-task/shared` through their public entry only, and never each other.
- The web app imports `@fena-test-task/shared` only, and follows FSD layer rules.
- Commits use conventional commit messages (commitlint). The pre-commit hook formats and lints staged files.
