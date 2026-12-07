# Decisions, assumptions and limitations

## Key decisions

- **Modular monolith, deployed as an API and a worker.** One codebase that is simple to run, with each part scaling on its own load. Modules talk only through public interfaces, so they could be split out later.
- **Postgres as the source of truth.** Redis holds only queues. If Redis loses its data, sweepers rebuild the jobs from Postgres.
- **Transactional outbox for email.** The email is saved in the same transaction as the payment and sent later by the worker. The payment never waits for it and is never undone by it.
- **Expiry as a delayed job, with a sweeper as backup.** Orders expire on time and do not depend on the browser.
- **Guarded updates and row locks.** Payment and expiry cannot both win, even with many instances running.
- **Idempotency keys** on place, pay and refund, so a double click or a retry has no side effects.
- **Server-side pricing in integer minor units**, snapshotted on the order, so receipts and refunds always match what was charged.
- **Shared zod contracts** between the backend and the frontend.
- **Support tickets are one way, answered by email.** A two way thread is a product of its own (inbox, unread states, notifications). A guest can write too, and their email is shown as not verified and never linked to an account. The confirmation email repeats none of the sender's text and is capped per address, so the form cannot send chosen words to a stranger.

## Technology choices

NestJS for its module structure, PostgreSQL + Drizzle for transactions and locks, Redis + BullMQ for delayed and retried jobs, React + TanStack Query for the UI, and Vitest, Testcontainers and Playwright for tests against real infrastructure.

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
