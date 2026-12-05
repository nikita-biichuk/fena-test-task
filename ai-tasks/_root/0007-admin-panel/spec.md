# 0007. Admin panel

**Date**: 2026-12-04
**Status**: Accepted

## Summary

The admin area that runs the shop: a dashboard, orders and their history, payment attempts, failed emails with retry, settings and email templates, plus editing of customers, products and coupons. It also mounts Bull Board for the queues. It is the last spec on purpose, so it can be trimmed if time runs short (priority order below).

## Outcome

A logged in admin can see how the shop is doing, find any order and its full story, fix failed emails, change business settings and email wording without a deploy, and manage customers, products and coupons, with every change audited.

## Acceptance criteria

- **AC-1**: the dashboard shows, for the last 7 days, last 30 days or all time: orders by status; conversion = orders paid divided by orders paid plus expired, among orders created in the window; refund rate = orders refunded divided by orders paid, among orders paid in the window; failed email count (outbox rows `failed` now); and revenue per currency = totals of orders paid in the window minus totals refunded in the window, including VAT, never summed across currencies. (`test`)
- **AC-2**: the orders list filters by status, currency and date, searches by order ID or the customer email stored on the order, and pages on the server. An order's detail shows its lines, totals, payment attempts, refund and full timeline. (`test`)
- **AC-3**: the transactions page lists payment attempts with order, amount, outcome and time. (`test`)
- **AC-4**: the failed emails page lists outbox rows with status `failed` and their `last_error`, so it survives a Redis flush. **Retry** moves a row back to `pending`, and it ends `sent` when SMTP works. (`test`)
- **AC-5**: the settings page edits every setting in `docs/initial-decisions.md` (Admin settings) within its bounds. An out of bounds value is rejected with the field's error. `orderExpiryMinutes` and `vatRates` are frozen onto each order when it is created, so changing them affects new orders only. Every other setting applies the next time it is checked. Every change is audited with before and after values. (`test`)
- **AC-6**: the email templates page lists each email type, edits its subject and Markdown body, shows the allowed variables and a live preview with sample data, and offers "reset to default". Saving a template with an undeclared or missing required variable is rejected. Every save is audited with before and after. (`test`)
- **AC-7**: an admin can edit a customer's name, email, delivery country and currency. Country and currency cannot change while the customer has a pending order (409 with the reason). Every edit is audited with before and after. (`test`)
- **AC-8**: an admin can edit a product's name, description, category, prices, stock and `allowSellingWhenOutOfStock`. Stock is set as an absolute number under the same row lock that orders use. The stock screen also shows how much is held by pending orders, for information only. Every edit is audited. (`test`)
- **AC-9**: an admin can create a coupon, expire it, assign it to customers, and see its redemptions. (`test`)
- **AC-10**: the audit log page filters by category, actor, target and date, and opens a row's metadata. (`test`)
- **AC-11**: Bull Board is reachable from the admin area and returns 401 or 403 to anyone who is not an admin. (`test`)
- **AC-12**: every admin endpoint requires an admin session. Admin pages have no horizontal page scroll at 375px (wide tables scroll inside their own container) and are usable by keyboard. (`verify`)

## Constraints

- UI uses theme tokens only (`bg-primary`, `text-muted-foreground`, `border-border` and so on). No literal colors in classes or styles (`text-[#4535]`, `bg-[rgb(...)]`) and no raw palette classes (`bg-blue-500`), so the palette changes in one place.
- Admin reads and writes go through each module's service. The admin module owns no business tables.
- Every admin write is audited in the same transaction, with the admin as actor and before and after values where something changed.
- Admin tables page, sort and filter on the server.
- Every list in the API, admin and customer alike, uses cursor (keyset) paging: `{ items, nextCursor, prevCursor }`, opaque cursors bound to their sort and filters, Next and Previous in the UI, no page numbers or totals.
- Settings and templates are validated by the shared zod schemas from spec 2.

## Non goals

- Managing admin accounts or roles.
- Exports, charts beyond the dashboard numbers, bulk edits.
- Template version history.
- The refunds queue (built in spec 6).

## Decisions

- **UI pages are designed with the `ui-ux-pro-max` and `frontend-design` skills on the current shadcn theme**: polished, consistent pages without a separate design phase; the brief says visual design is not a priority, so no design files.
- **Priority if time runs short**: orders and transactions, failed emails, settings and templates, audit log, dashboard, then customer, product and coupon editing. Customer and product editing goes beyond the brief on purpose.
- **Tables use TanStack Table with server side paging**: the shadcn data table pattern from `docs/initial-decisions.md`, and lists stay fast as data grows.
- **Bull Board mounted inside the API behind the admin guard**: no extra service to run, and only admins see queue internals.

## Left to the builder

Endpoint paths, page layouts in the current shadcn style, which filters are combinable, the template preview's sample data, and dashboard query shapes.

## Context

The brief asks to view orders, their details and statuses, and to perform order actions. A real shop also needs to see failed emails, adjust rules like the expiry time, and fix data. Settings and templates already exist in the database from spec 2; this spec gives them a screen.

## Rationale

Routing every write through module services keeps boundaries and audit in one place, at the cost of some thin pass through methods. Server side paging is more work than loading everything, but the list pages stay usable with real data. Putting the trim order in the spec makes cutting scope a planned choice rather than an accident.
