# Email templates and rendering

## Templates

- One row per email type in `email_templates` (subject and body with `{{variable}}` placeholders), seeded from `EMAIL_TEMPLATE_DEFINITIONS` in `packages/shared/src/email/email.ts` (which also lists each type's variables).
- Admins edit them at Admin → Email templates, with a preview (`POST` preview counts as a read: `@CountAsRead()`) and a reset to default.
- `EmailTemplatesService` (`templates/templates.service.ts`): read, update, reset, preview; writes are audited with before and after.

## Rendering (`domain/render-email.ts`, `domain/email-layout.ts`)

`renderEmail(template, variables, supportEmail)`:
1. Fills the placeholders.
2. Sanitises the body HTML (`sanitize-html`, an allow list of tags).
3. Wraps it in one branded layout: table markup with inline styles; a link alone in its paragraph becomes a navy button; the footer says "Need help? Email <support address>" as a `mailto:`.
4. Builds the plain text part from the body plus the same footer line.

The admin preview returns the same document, so the stored HTML, the sent email and the preview are one string.

Colours: `EMAIL_THEME` in `domain/email-theme.ts` is the only hex outside the web stylesheet (email clients have no CSS variables). `apps/web/scripts/contrast.test.ts` fails if it drifts from the web light theme.

## Variables

- Money variables carry `formatMoney` output with the currency sign (`£34.80`); a template never adds `{{currency}}` after them.
- `supportEmail` is added at render time (never stored on the row) and only `account_suspended` declares it; the footer carries the address for every email.
- `support_ticket_received` has only `ticketNumber`: it must never repeat a sender's text.

## Changing a default text

A migration rewrites a stored template only while its subject and body still equal the old default (so an admin's edit is never overwritten). Examples: migrations `0005`, `0009`, `0017`, `0018`, `0021`. Deploy such a migration with its code while the relay is drained (a row rendered by old code after the migration can show a total without or with a double currency; cosmetic, heals itself).

## Adding an email type

1. Add the type and its variables to `EMAIL_TYPES` / `EMAIL_TEMPLATE_DEFINITIONS` in shared.
2. A migration inserting the template (and the seed picks it up).
3. Call `OutboxService.enqueue` inside the business transaction.
4. Update `database-scripts.int.test.ts` (template count) and add an email pipeline test that checks Mailpit.
5. If it is about a customer, make sure deletion anonymises it (it does when the row records the customer, order or address).
