# 0008 part 12. A way to contact support

**Parent**: [spec.md](spec.md)

Added after the engineer noticed that the app tells people to "contact support" (a suspended account, the read only email, the deletion rules) with no way to do it. Agreed with the engineer: a support email address, not a ticket system.

## Acceptance criteria

- **AC-48**: a new admin setting `supportEmail` (Settings, validated as an email, audited like every setting change, seeded with `support@fena-test-task.example`) is the one support address, readable without login through the public settings or shop config the storefront already loads. (`test`)
- **AC-49**: every place that tells a person to contact support links to that address with a `mailto:` link whose text names it ("Email support@…"), never a bare "Contact support": the suspended account messages (verify page, checkout and pay refusals), the read only email in account Settings, the deletion danger zone, the 404 and error pages, and any other such text the builder finds. The storefront footer shows "Need help? Email support@…" on every shop and account page. (`test` + `verify`)
- **AC-50**: every email carries the support address in the branded layout's footer, and is sent with a `Reply-To` header of that address, so a reply reaches support. The `account_suspended` email names it in its default text (a migration updates the stored template only while it still equals the old default, as earlier template changes did). (`test` + `verify` in Mailpit)

## Non goals

- Support tickets, a contact form, live chat, a help centre.

## Decisions

- **An address, not tickets**: tickets are a separate product (inbox, statuses, replies, notifications); an admin editable address closes every dead end with no new workflow.

## Left to the builder

Where the setting lives in the settings tabs, how the storefront reads it, the footer layout, and how the email layout gets the address at render time.
