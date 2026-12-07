# Notifications module (email)

`modules/notifications/`. Every email the app sends. Tables: `email_outbox`, `email_templates`.

| File | Covers |
| --- | --- |
| [outbox-and-delivery.md](outbox-and-delivery.md) | Enqueue, relay, send, retries, dead letter, admin retry, anonymisation |
| [templates.md](templates.md) | Email types, templates, rendering, layout, adding a new email |

## The one rule

Business code never talks to SMTP. It calls `OutboxService.enqueue` inside its own transaction, so the email row is saved if and only if the business change commits. The worker sends later.

## Email types (`packages/shared/src/email/email.ts`)

`test`, `magic_link`, `order_confirmation`, `refund_completed`, `refund_rejected`, `account_suspended`, `support_ticket_received`.

## Sub folders

| Folder | Holds |
| --- | --- |
| `outbox/` | `OutboxService` (enqueue, retry, retryAll, anonymiseFor, hasQueuedSince, countQueuedTo), repository, anonymisation repository, maintenance purge |
| `jobs/` | `outbox-relay` processor and service, `email` processor, `EmailDeliveryService`, `MailTransport` (SMTP, `Reply-To`) |
| `templates/` | `EmailTemplatesService` (read, update, reset, preview) |
| `domain/` | `render-email.ts`, `email-layout.ts`, `email-theme.ts`, `email-retry.ts`, `email-variables.ts`, `outbox-status.ts` |

## Outbox row states

`pending` → `queued` (relay put it on the queue) → `sent`, or → `failed` after the last attempt (dead lettered). A failed row can be retried by an admin (back to `pending`).
