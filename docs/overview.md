# Overview

What the app does, what it is built with, and the main decisions, assumptions and limitations.

## The app

An online shop for the UK and Ireland, with an admin panel behind it.

| Area | What you can do |
| --- | --- |
| Shop | Browse products, switch region (prices in GBP or EUR), build a cart, check out with a coupon, see VAT and the discount per line |
| Orders and payments | Pay through a simulated provider (success or failure), see a timeline, let an unpaid order expire after 10 minutes, reorder |
| Refunds | Request a full refund of a paid order within 30 days, follow it until it is refunded or rejected |
| Account | Log in with a magic link, see an overview, orders, payments and refunds, edit details, delete the account |
| Support | Send a ticket from the Contact support button, as a customer or a guest, and get a confirmation email |
| Admin | A dashboard, orders, transactions, refunds, customers (suspend, delete), products, coupons, support tickets, failed emails, the audit log, settings, email templates, and the job queues (Bull Board) |

Every email goes to Mailpit locally, so you can see what a customer would get.

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript 6 (strict), Node 24 | One language across the API, the worker and the UI |
| Monorepo | pnpm workspaces, shared versions in one catalog | One install, one version of each library |
| Backend | NestJS 11, a modular monolith run as an API and a worker | Clear module boundaries without the cost of microservices |
| Contracts | zod 4 in `packages/shared`, used by both sides | A request or response shape is defined once |
| Database | PostgreSQL with Drizzle ORM and SQL migrations | Transactions, row locks and constraints for money and stock |
| Jobs | Redis with BullMQ | Delayed jobs (order expiry), retries and a dead letter queue |
| Email | Nodemailer through a transactional outbox, Mailpit locally | Email never delays or undoes a payment |
| Logging | pino | Structured JSON logs with a request ID |
| Frontend | React 19, Vite, React Router, TanStack Query and Table | A fast SPA with cached server data and server side paging |
| UI | Tailwind 4 and shadcn/ui (Radix) | Accessible components that live in the repo and can be edited |
| Frontend structure | Feature-Sliced Design, checked by Steiger | Code for one page stays in that page |
| Tests | Vitest, Supertest, Testcontainers, Playwright | Integration tests run against real Postgres, Redis and Mailpit |
| Tooling | ESLint (with boundary rules), Prettier, husky, commitlint, GitHub Actions | The architecture rules are enforced, not just written down |

## Repo layout

| Folder | Holds |
| --- | --- |
| `apps/api` | The HTTP entry point (bootstrap only) |
| `apps/worker` | The background worker entry point (bootstrap only) |
| `apps/web` | The React app: shop, account and admin |
| `packages/server-core` | All backend code: `infrastructure/` (database, queues, security, errors) and `modules/` (orders, payments, refunds, tickets and the rest) |
| `packages/shared` | zod contracts and helpers used by both sides |
| `tools/e2e` | Playwright journeys |
| `tools/lint-tests` | Proofs that the import and structure rules fire |
| `ai-tasks/` | One spec per task, with its reviews and decision log |

## Key decisions

- **Modular monolith, deployed as an API and a worker.** One codebase that is simple to run, with each part scaling on its own load. Modules talk only through public interfaces, so they could be split out later.
- **Postgres as the source of truth.** Redis holds only queues. If Redis loses its data, sweepers rebuild the jobs from Postgres.
- **Transactional outbox for email.** The email is saved in the same transaction as the payment and sent later by the worker. The payment never waits for it and is never undone by it.
- **Expiry as a delayed job, with a sweeper as backup.** Orders expire on time and do not depend on the browser.
- **Guarded updates and row locks.** Payment and expiry cannot both win, even with many instances running.
- **Idempotency keys** on place, pay and refund, so a double click or a retry has no side effects.
- **Server-side pricing in integer minor units**, snapshotted on the order, so receipts and refunds always match what was charged.
- **Shared zod contracts** between the backend and the frontend.
- **Cursor paging on every list**, so a page stays fast and stable as data grows.
- **Support tickets are one way, answered by email.** A two way thread is a product of its own (inbox, unread states, notifications). A guest can write too, and their email is shown as not verified and never linked to an account. The confirmation email repeats none of the sender's text and is capped per address, so the form cannot send chosen words to a stranger.

## Business assumptions

- An unknown email cannot place an order. Currency and VAT come from the customer's country (GB 20%, IE 23%).
- The discount is applied before VAT. Rounding is per line, half up.
- One coupon per order. It must be assigned to the customer and not expired, and a category coupon applies only to lines in its category.
- Stock is reserved when the order is placed and released on expiry or refund.
- A failed payment leaves the order payable until it expires (10 minutes, configurable).
- Refunds are full only, within 30 days, and need an admin's approval.
- Login is by magic link. Authentication was out of scope, but "my orders" and refund approval need a user.

## Known limitations

- Payments are simulated, and the payment holds a row lock during the provider call (fine for the mock, not for a real provider).
- Only two countries and two currencies are supported.
- Admins log in by magic link only, with no 2FA.
- A support ticket keeps its text and email for 90 days after it is closed, then is anonymised (the same rule as a deleted account), so a guest's data does not stay forever. Two way replies, attachments, assignment and SLAs are not built (see Production readiness in the architecture).
- If Redis is down, rate limiting lets requests through and jobs wait until it is back.
