# Audit module

`modules/audit/`. An append only record of what happened. Table: `audit_logs`.

## Writing

`AuditService.record(entry)` inside the business transaction, so an audit row exists if and only if the change committed. An entry has a category, an action, an outcome, an actor (`{ type, id }`), an optional target (`{ type, id }`; for anything about an order the target is the order) and metadata. `record` parses the metadata and refuses secrets in it (`assertNoSecrets`).

- Actions and their categories are listed in `packages/shared/src/audit/audit.ts` (`order.created`, `order.paid`, `refund.approved`, `ticket.closed`, `notification.email_sent`, ...). A new action goes there.
- Actor: the customer, an admin (`adminActor(principal)`), or the system (jobs).
- Admin writes carry `metadata.changes` with before and after values (`changes.ts` builds the diff).
- The request ID, IP and user agent are recorded (`request-origin.ts`).

## Append only

A database trigger refuses `UPDATE`, `DELETE` and `TRUNCATE` on `audit_logs`, with one exception: personal data redaction on account deletion.

## Redaction (`redaction.ts`, `AuditService.redactPersonalData`)

Migration `0019` added `redacted_at` and lets the trigger pass exactly one kind of `UPDATE`: inside a transaction that set `app.audit_redaction`, it stamps `redacted_at` once and changes only `metadata.changes.name`, `.email` and `.suspensionReason` (to `DELETED_ACCOUNT_TEXT_REMOVED`). IPs and user agents of auth rows stay.

## Reading

- Admin audit log: `GET /api/admin/audit` (cursor paged; filters by category, action, outcome, actor type and ID, target type and ID, and `from`/`to`/`tz` days in the browser's zone).
- The order timeline is built from audit rows (`modules/orders/domain/timeline.ts`, whitelist of fields).

## Rules

- Every admin write audits in the same transaction.
- Never put secrets in metadata. Personal data in `changes` is fine only because deletion redacts it; if you add a new personal field, extend the redaction.
