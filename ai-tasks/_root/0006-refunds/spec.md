# 0006. Full refunds with admin approval

**Date**: 2026-12-04
**Status**: In Progress

## Summary

A logged in customer can request a full refund for a paid order. An admin approves or rejects it, then simulates the provider's outcome, and the worker completes or fails the refund. The customer gets an email when the refund completes or is rejected. This spec includes the admin refunds queue page.

## Outcome

Customers see their refund requests and their status in the account area. Admins work through a queue of requests. Every step is audited, a failed refund can be retried, and a refund stuck halfway is picked up again after a restart.

## Acceptance criteria

- **AC-1**: a logged in customer can request a full refund for their own `paid` order within `refundWindowDays` (from settings) of the payment. A request outside the window, for an unpaid order, or for an order that already has an open or completed refund returns 409 with the reason. Another customer's order returns 404. The request requires an `Idempotency-Key`, with the same rules as pay in spec 5 (scoped per endpoint and order, 24 hours, 409 while in flight). The window uses the current `refundWindowDays` value at the moment of the request. (`test`)
- **AC-2**: a new request is `requested`, and the order page and account area show "Refund requested". (`test`)
- **AC-3**: the admin refunds queue lists requests with order, customer, amount and age. An admin can approve, or reject with a required reason. A rejection emails the customer with the reason, and the order stays `paid`. (`test`)
- **AC-4**: on an approved refund the admin clicks **Simulate refund success** or **Simulate refund failure**, and a worker job processes it. Success ends `refunded`, sets the order to `refunded`, adds the stock back, leaves the coupon redemption `consumed` (a single use coupon stays used), and emails the customer. Failure ends `refund_failed` with no customer email, and the admin can retry with the same buttons. (`test`)
- **AC-5**: a refund stuck in `processing` (for example after a worker crash) is picked up again by a sweeper and ends `refunded` or `refund_failed`. (`test`)
- **AC-6**: a refund does not change the customer's order counters. (`test`)
- **AC-7**: every refund transition is audited with its actor (customer, admin or system). (`test`)
- **AC-8**: the account area has a refund requests page showing each request and its status, usable at 375px. (`verify`)

## Constraints

- UI uses theme tokens only (`bg-primary`, `text-muted-foreground`, `border-border` and so on). No literal colors in classes or styles (`text-[#4535]`, `bg-[rgb(...)]`) and no raw palette classes (`bg-blue-500`), so the palette changes in one place.
- Refund statuses are `requested`, `approved`, `rejected`, `processing`, `refunded`, `refund_failed`, defined in `packages/shared`. The order payment status gains `refunded`.
- An order has at most one refund that is not `rejected`, enforced by the database.
- The refund amount is always the order's stored total. Nothing is recalculated.
- The mock provider sits behind the same provider interface as payments.
- The simulated outcome the admin picks is stored on the refund row in the same guarded update that moves it to `processing`. The job and the sweeper read it from there, never only from job data.
- Refund emails use the outbox and admin editable templates from spec 2.

## Non goals

- Partial refunds (excluded by the brief).
- Customers cancelling a refund request.
- Automatic approval rules.

## Decisions

- **UI pages are designed with the `ui-ux-pro-max` and `frontend-design` skills on the current shadcn theme**: polished, consistent pages without a separate design phase; the brief says visual design is not a priority, so no design files.
- **Email on refunded and on rejected only**: the customer hears the final answer either way; a failed attempt stays internal until an admin retries.
- **Admin approval before the provider is called**: matches `docs/initial-decisions.md` and keeps a human in the loop for money going out.
- **The refunds queue page is built here, not in spec 7**: the flow is not testable end to end without it.

## Left to the builder

Table shapes, the queue page layout and filters, email wording, how the simulated outcome reaches the job, and the sweeper timing.

## Context

The brief asks for full refunds of paid orders, simulated locally. Money leaving the business usually needs a person to approve it, and the provider can fail or the worker can crash mid refund.

## Rationale

Splitting approval from processing lets the queue show a clear state and lets failures retry safely. Releasing stock on refund follows `docs/initial-decisions.md`, at the cost of assuming refunded goods return to stock. A refund that fails stays visible to admins instead of alarming the customer, which means a customer may wait longer before hearing anything.
