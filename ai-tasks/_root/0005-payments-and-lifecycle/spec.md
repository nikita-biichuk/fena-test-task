# 0005. Payments, expiry and order confirmation

**Date**: 2026-12-04
**Status**: In Progress

## Summary

This makes orders move: simulated payments that succeed or fail, automatic expiry after the order's deadline even with no browser open, and a confirmation email that never slows or breaks payment. It also adds safe retries (idempotency), reorder for expired orders, and an order timeline. It runs across the api and the worker and is safe when both race.

## Outcome

On the order page a customer can simulate a successful or failed payment. A paid order gets a confirmation email with its details. An unpaid order becomes `expired` on time, releasing its stock and coupon, whether or not anyone is watching. Double clicks, retries and a payment racing the expiry never produce two payments or a paid and expired order.

## Acceptance criteria

- **AC-1**: **Pay (success)** marks the order `paid`, records a `succeeded` payment attempt, adds 1 to the customer's `completedOrdersCount`, marks the coupon redemption `consumed`, and writes the confirmation outbox row, all in one transaction. The response does not wait for the email. (`test`)
- **AC-2**: **Pay (fail)** records a `failed` attempt with a reason. The order stays `pending` and payable until it expires. (`test`)
- **AC-3**: pay requires an `Idempotency-Key` header. Repeating a request with the same key returns the stored response and creates no new attempt. The same key with a different body returns 422. A duplicate that arrives while the first request is still running gets 409. A key whose first request never finished runs again. Keys are scoped per endpoint and order and kept for 24 hours. (`test`)
- **AC-4**: an order can have only one successful payment, enforced by the database. Paying a `paid` or `expired` order returns 409. (`test`)
- **AC-5**: a pending order becomes `expired` at its `expires_at` with no browser open: its stock and coupon redemption are released, `abandonedOrdersCount` goes up by 1, and the change is audited. No expiry email is sent. (`test`)
- **AC-6**: a pending order past `expires_at` whose delayed job was lost is expired by a sweeper within about a minute. (`test`)
- **AC-7**: when a payment and the expiry run at the same moment, exactly one wins and the order ends either `paid` or `expired`, never both. (`test`)
- **AC-8**: the confirmation email arrives in Mailpit with the order's lines, quantities, discount, VAT, total and currency, using the admin editable template from spec 2. With `emailFailureRate` at 1 the order stays `paid` and the email retries; once the rate is back to 0 it ends `sent`. (`test`)
- **AC-9**: the order page shows status changes without a reload. When the countdown reaches zero the page shows the order as expired. Expired orders keep an Expired badge in lists. (`verify`)
- **AC-10**: **Reorder** on an expired order (by its owner or the holder of its private link) refills the cart with the same items and opens checkout, so the customer sees a fresh quote before placing a new order. Items no longer available are left out, the coupon is reapplied only if still eligible, and the customer is told what changed. (`test`)
- **AC-11**: after a guest pays, the page offers "Log in to track your orders", which sends a magic link to the order's email. (`verify`)
- **AC-12**: the order page shows a timeline built from audit rows: created, each payment attempt, paid or expired, confirmation email sent. Each entry shows only its time, a label, and for payment attempts the outcome and failure reason. No IPs, user agents, request IDs or error details. (`test`)
- **AC-13**: a logged in customer has a "My payments" page listing their payment attempts (order, amount, outcome, time), newest first. (`test`)
- **AC-14**: pay is limited to 10 requests per order per minute; over the limit returns 429 as problem details. (`test`)
- **AC-15**: one Playwright test runs the main journey end to end in a browser: browse, add to cart, check out with a seed customer's email, pay successfully, and see the order as paid. (`test`)

## Constraints

- UI uses theme tokens only (`bg-primary`, `text-muted-foreground`, `border-border` and so on). No literal colors in classes or styles (`text-[#4535]`, `bg-[rgb(...)]`) and no raw palette classes (`bg-blue-500`), so the palette changes in one place.
- Payments go through a `PaymentProvider` interface with a mock implementation, and every result goes through one `handleResult` path, so a real provider or webhook can be added later.
- Each payment attempt is its own row.
- Expiry and payment both change status only through a guarded update on `pending`. Pay locks the pending order row for the whole call, including the provider call, so expiry cannot win while money is being taken. The production notes say a real provider would need an explicit "payment in progress" state instead of a long lock.
- The delayed expiry job uses the order ID as its job ID. Every job handler is idempotent.
- An email failure never changes payment or order status.
- Pay is only allowed to the order's owner or the holder of its private link.

## Non goals

- Real payment providers, webhooks, 3D Secure, partial payments.
- Expiry emails or reminders.
- Refunds (spec 6).

## Decisions

- **UI pages are designed with the `ui-ux-pro-max` and `frontend-design` skills on the current shadcn theme**: polished, consistent pages without a separate design phase; the brief says visual design is not a priority, so no design files.
- **Idempotency keys stored in Postgres for 24 hours, scoped per endpoint and order**: they must survive restarts and work across instances.
- **Delayed job per order plus a sweeper every minute**: the job gives on time expiry and shows BullMQ delayed jobs at work, which the brief asks to demonstrate, and the sweeper covers lost jobs, because Postgres, not Redis, is the source of truth. Runner up: a sweeper alone every few seconds, simpler but less precise.
- **The order page polls for status**: simple and enough at this scale; the runner up, server sent events, adds connection handling across instances.
- **Timeline comes from audit rows**: no second event store, and the audit log already records every change.

## Left to the builder

Attempt and idempotency table shapes, failure reasons for the mock, polling interval, the confirmation template's default wording and layout, and the reorder page flow.

## Context

The brief asks for simulated successful and failed payments, expiry after 10 minutes that does not depend on the browser, and a confirmation email that never delays payment or is lost on a temporary failure. The system may run several api and worker instances and restart at any time.

## Rationale

Guarded updates make the payment and expiry race a database question with one winner, with no locks held across calls. The outbox from spec 2 gives "email never lost, never blocking" for free. Polling costs a few extra requests per open order page but needs no sticky connections. Locking the order during pay is fine with an instant mock but would hold a row lock for seconds with a real provider, which is why the production notes name the alternative. Keeping idempotency in Postgres is slower than Redis, but a lost key could double charge in a real system.
