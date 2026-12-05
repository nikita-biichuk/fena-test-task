# tools/e2e

## Overview

One Playwright journey in a real browser against the whole stack: browse, add to cart, check out with a seed customer's email, pay successfully and see the order as paid. It is not a Vitest project and `pnpm test` never runs it.

## Key files

| File                            | Owns                                                                                                                                                        |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `playwright.config.ts`          | projects `headless` and `headed` (slowMo 400 ms), and the `webServer` that starts the stack                                                                 |
| `src/stack.mjs`                 | pnpm infra:up, a database of its own, build and start api and worker, then Vite                                                                             |
| `src/stack-env.mjs`             | the env of the stack: the values of the four `.env.example` files (api, worker, web, server-core; never a `.env`) with its own database, Redis db and ports |
| `tests/checkout-journey.e2e.ts` | the journey (files end in `.e2e.ts` so Vitest never picks them up)                                                                                          |

## Commands

```bash
pnpm e2e                                  # headless; starts everything it needs (Docker must be running)
pnpm e2e:headed                           # visible browser window, every step slowed by 400 ms
pnpm --filter @fena-test-task/e2e exec playwright install chromium   # once, installs the browser
```

## Conventions

- The run owns the `fena_test_task_e2e` database (reset to the seed on every start), Redis database 14, api port 3100 and web port 5273, so it never touches `pnpm dev` or its data. Locally an already running stack on those ports is reused, and a reused stack is not reset (the seed product's stock of 25 drops by one each run), so stop it to start clean. The run shares the dev Mailpit inbox (:8025) and the compose Postgres and Redis.
- The api runs with the real general rate limit (300 reads and 60 writes a minute per client, `packages/server-core/AGENTS.md`); the journey sends a few dozen requests from one address, far below it, so nothing is raised. A new journey that sends more than a few dozen writes a minute has to be split or paced, not given a bigger limit.
- Select by role and label, like a user would. Seed data comes from `pnpm db:seed` (`seed-customer-gb@example.com`, `Oak Coffee Table`).
- CI runs it as its own `e2e` job. Playwright stops the stack with SIGTERM (`gracefulShutdown`), so the servers do not stay behind.

## Gotchas

- The first run builds the api and the worker and pulls the compose images, so allow a few minutes.
- The Vite proxy target comes from `API_PROXY_TARGET` (defaults to port 3000).

_Drafted by /develop from the spec 0005 build, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
