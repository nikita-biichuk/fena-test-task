# Tickets module (support)

`modules/tickets/`. One way support tickets, answered by email. Table: `support_tickets`. Spec: `ai-tasks/_root/0010-support-tickets/spec.md`, decisions D-1 to D-30 in its `reviews/decisions.md`.

## Nest modules

| Module | Loaded by | Holds |
| --- | --- | --- |
| `TicketsModule` | API | `POST /api/tickets`, `TicketsService`, `TicketsAdminService` |
| `TicketsCoreModule` | API, account deletion, worker maintenance | Repository, `TicketAnonymisationService` (no HTTP, Redis or auth) |

## Create (`tickets.service.ts`, `POST /api/tickets`)

- `OptionalSessionGuard`; `Idempotency-Key` required, endpoint `tickets.create`; key scope `customer:<id>` or, for a guest, `guest:<sha256(email + IP)>` (one guest can never replay another's key). An admin session counts as a guest.
- Logged in customer: inside the idempotent work, lock the customer `FOR KEY SHARE` first (a deleted account is 401; a deletion either waits or committed first), the email is the customer row's (the body's is ignored), an optional linked order checked by `CustomerOrdersService.assertOwnedBy` (404 for another's), only its ID stored, `customer_id` set.
- Guest: email required and normalised; the deleted placeholder is 422 `TICKET_EMAIL_NOT_ALLOWED`; linking an order is 422 `TICKET_ORDER_NEEDS_LOGIN`; `customer_id` stays null, never set by matching the email.
- Limits: subject 120, message 2000 characters; 5 tickets an hour per client (`TICKET_RATE_LIMITS`, client `customer:<id>` else `ip:<ip>`), charged inside the idempotent work after the ownership check.
- Confirmation `support_ticket_received` (variable `ticketNumber` only, never the sender's text) queued in the same transaction unless `OutboxService.countQueuedTo` shows 3 in the last hour for the address; a `pg_advisory_xact_lock` on the address serialises concurrent sends. The ticket is saved either way, and the answer never promises an email.
- Ticket number: `ticketReference` = `T-` + the 8 character order reference scheme.
- Creation is not audited. Nothing reads a ticket back to its sender.

## Admin (`tickets-admin.service.ts`, `modules/admin/tickets/admin-tickets.controller.ts`, `AdminGuard`)

| Route | Does |
| --- | --- |
| `GET /api/admin/tickets` | `status` open (default), closed or all; newest first; keyset over `(created_at, id)` |
| `GET /api/admin/tickets/counts` | `{ open }` for the nav badge and the dashboard |
| `GET /api/admin/tickets/:id` | Detail; sender name from `CustomersService` (no join) |
| `POST /api/admin/tickets/:id/close`, `/reopen` | Guarded updates; 409 `TICKET_ALREADY_CLOSED`, `TICKET_NOT_CLOSED`, `TICKET_ANONYMISED`; a plain 409 when another admin changed it in between; audits `ticket.closed` / `ticket.reopened` with `changes.status` |

## Anonymisation (`ticket-anonymisation.service.ts`)

Used by account deletion (`anonymiseFor`, tickets of the customer or carrying their email, after the customer lock) and the maintenance sweep (`anonymiseClosed`, closed 90 days, `SKIP LOCKED` batches). Sets email to the placeholder (the customer's ID on deletion, the ticket's on the sweep), subject and message to `DELETED_ACCOUNT_TEXT_REMOVED`, status `closed` (keeping `closed_at`), `anonymised_at`, and writes one `ticket.anonymised` audit row with `changes.status` only. An anonymised ticket never reopens.

## Web

The Contact support button and form live in `apps/web/src/widgets/storefront-layout/` (see [../../web/areas.md](../../web/areas.md)); admin pages in `apps/web/src/pages/admin/tickets` and `ticket-detail`.

## Tests

`test/integration/tickets.int.test.ts` (including a two connection deletion versus send race), the ticket cases of `maintenance-sweeper.int.test.ts`, `tools/e2e/tests/support-ticket-journey.e2e.ts`.
