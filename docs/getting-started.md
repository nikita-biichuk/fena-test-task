# Getting started

## Requirements

Node 24, pnpm 10 (`corepack enable`), Docker.

## Run it

```bash
pnpm install
pnpm bootstrap   # creates .env files, starts Postgres, Redis and Mailpit, migrates, seeds
pnpm dev         # starts the api, the worker and the web app
```

| What | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| API | http://localhost:8888/api |
| Mailpit (all emails) | http://localhost:8025 |

## Log in and try it

| Account | Email |
| --- | --- |
| Customer, UK (GBP) | `seed-customer-gb@example.com` |
| Customer, Ireland (EUR) | `seed-customer-ie@example.com` |
| Admin | `seed-admin@example.com`, at http://localhost:3000/admin/login |

There are no passwords. Login uses a magic link, which you open from Mailpit. Coupons: `WELCOME10` works for both customers, and `OLD25` is expired.

A quick walk through:

1. Add products to the cart, check out with a customer email and apply `WELCOME10`.
2. Place the order, then try **Pay (fail)** and **Pay (success)**.
3. Find the confirmation email in Mailpit.
4. Request a refund. As admin, approve it under **Refunds** and simulate success.
5. Leave an order unpaid to see it expire. To make that quicker, set **Settings → Minutes to pay** to 1.

You can also run `pnpm e2e:headed` to watch the whole flow play in a browser. Before the first run, install the browser with `pnpm --filter @fena-test-task/e2e exec playwright install chromium`.

## Checks

```bash
pnpm test        # unit and integration tests (Docker must be running)
pnpm e2e         # browser tests
pnpm lint && pnpm typecheck && pnpm build
```

## Useful commands

| Command | Does |
| --- | --- |
| `pnpm infra:down` | Stop Docker services, keep data |
| `pnpm db:reset` | Recreate the database and seed it again |

If the api refuses to start, run `pnpm db:migrate` or check the `.env` beside the app.
