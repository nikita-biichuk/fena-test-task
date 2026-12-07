# Outbox and delivery

## Enqueue (`outbox/outbox.service.ts`)

`OutboxService.enqueue({ type, to, variables, ... })` inserts a `pending` row in the caller's open transaction. The row records the request ID and what it is about (customer, order, address) so it can be anonymised later. Secret variables (a login link) are marked so they can be dropped once sent.

## Relay (`jobs/outbox-relay.service.ts`, every 3 s)

1. Rows stuck in `queued` for over 5 minutes go back to `pending` (a job Redis lost).
2. Claim up to 100 `pending` rows → `queued`.
3. `addBulk` one `email` job per row with `jobId` = outbox row ID (a second add for the same row is ignored while the job exists), job options per type (`jobOptionsFor`).
4. If adding to Redis fails, the claimed rows revert to `pending`.

## Delivery (`jobs/email.processor.ts`, `jobs/email-delivery.service.ts`)

1. Load the row; a row that is not `queued` is never sent (skipped), which makes a repeated job harmless.
2. Render once on the first attempt and store subject, HTML and text on the row (`storeRendering`, guarded on `to_email`); retries resend the stored content.
3. `MailTransport.send` with `Reply-To` = the `supportEmail` setting at send time.
4. Mark `sent`, drop secret variables, audit `notification.email_sent` (with `emailType`).
5. `emailFailureRate` (setting) can make sends fail on purpose for demos.

## Retries (`domain/email-retry.ts`, `jobs/email-job.ts`)

- 10 attempts, capped exponential wait: 30 s doubling to at most 30 minutes (about two hours in all). BullMQ's exponential backoff has no cap, so the email worker answers a custom `capped-exponential` strategy through `QueueProcessorOptions.backoffStrategy`.
- A login link gets 5 attempts (about 8 minutes, inside its 15 minute life).
- A failed attempt moves `queued_at` to the end of the wait, so the relay's 5 minute stuck timer never steals a row that is only waiting.
- After the last attempt: row `failed`, job moved to `email-dlq`.

## Admin retry

- `POST /api/admin/emails/:id/retry`: one row back to `pending`.
- `POST /api/admin/emails/retry-all`: up to 200 of the oldest failed rows (optional type filter), one audited transaction, 6 a minute per client, one `notification.email_retried` audit row each with `bulk: true`, answer says how many remain.
- Rows sent to a deleted account placeholder are never retried (409 `EMAIL_RECIPIENT_DELETED`).

## Anonymisation (`outbox/outbox-anonymisation.repository.ts`)

`OutboxService.anonymiseFor` (account deletion): every row about the customer, their orders or their address gets the placeholder recipient, `name` and secret variables replaced, and stored renderings rewritten; unsent rows end `failed` with "recipient deleted".

## Counters used by other modules

- `hasQueuedSince(to, type, since)`: once per suspension notice.
- `countQueuedTo(to, type, window)`: the ticket confirmation cap (3 an hour per address).

## Purge

`OutboxMaintenanceService.purgeSent` (maintenance): `sent` rows older than 90 days. `failed` rows stay for the admin.
