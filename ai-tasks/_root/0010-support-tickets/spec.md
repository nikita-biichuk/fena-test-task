# 0010. Support tickets, one way

**Date**: 2026-12-07
**Status**: In Progress

## Summary

Today the app shows a support email address, but nothing in the app records a request for help. This spec adds one way support tickets: anyone sends a message from a floating Contact support button, it lands in an admin Tickets list, and the admin answers by email and closes it. There are no replies inside the app, so it stays small.

## Outcome

On every shop and account page, a Contact support button in the bottom right opens a short form. A logged in customer can link one of their orders; a guest gives an email. The sender sees a ticket number and gets a "we got your message" email. Admins see a count of open tickets in the nav and on the dashboard, open a ticket to see who sent it and the linked order, reply from their own mail client, and close or reopen it.

## Acceptance criteria

- **AC-1**: a floating Contact support button sits in the bottom right of every shop and account page (not the admin area). It opens the form without leaving the page, is keyboard reachable with a visible focus and an accessible name, and moves up while a toast shows. At 375 px and 1280 px, in light and dark, it covers none of: a toast, the cart's checkout button, the checkout and pay buttons, and the pager at the bottom of a list. (`test` + `verify`)
- **AC-2**: the form asks for a subject (required, at most 120 characters) and a message (required, at most 2000 characters), and shows how many characters are left near the limit. A guest also gives an email (required, validated; a deleted account placeholder address is refused with 422). For a logged in customer the email is their account email, shown and not editable, and the server takes it from the session, never from the request. Errors show beside the field. (`test`)
- **AC-3**: a logged in customer may link one of their own orders, picked in a searchable combobox (the shadcn Combobox: a popover with a search box) that lists their orders newest first and loads the next page by cursor as they scroll to the end of the list, with no fixed cap. Typing searches on the server across all their orders, not only the loaded ones, by order reference or product name, and the list shows a loading row while a page loads and an empty message when nothing matches; it is fully keyboard usable and labelled. A guest cannot link an order. The server refuses an order of another customer like any other foreign record (404). The ticket stores only the order's ID, no copy of order data. (`test`)
- **AC-4**: sending saves an `open` ticket with its ticket number, the sender's email, the customer when logged in, the linked order if any, subject, message and the time. The ticket number is `T-` and the first 8 characters of the ticket ID in upper case, the same scheme as order references. The form then shows the ticket number and never promises an email (the email may be capped, AC-5). (`test`)
- **AC-5**: the sender gets a `support_ticket_received` email through the outbox, editable in the admin email templates like the others, with the ticket number. The support address comes from the existing email footer, not the body. It repeats none of the sender's text (no subject, no message), so the form cannot be used to send someone else chosen words. One address gets at most 3 of these emails an hour, counted only for tickets that were saved; past that the ticket is still saved and no email is queued. (`test` + `verify` in Mailpit)
- **AC-6**: creating a ticket needs an `Idempotency-Key`, so a double click or a retried request saves one ticket. A logged in sender's key is scoped to their customer; a guest's key is scoped to a hash of their email and their IP, so one guest can never replay another's request or read back their ticket number. The same key with a different body is the usual 422. (`test`)
- **AC-7**: creating a ticket is limited to 5 an hour per client (the session, else the IP) on top of the general limit; over it is 429 with `Retry-After`, and the form says to try again later. A suspended customer, who cannot log in, can still send a ticket as a guest. (`test`)
- **AC-8**: the admin area has a Tickets page in the nav, with the number of open tickets beside it. The list pages by cursor like every list, filters by status (Open by default, Closed, All), newest first, and shows the ticket number, subject, sender (customer name, or Guest), email, linked order and time. The dashboard shortcuts show the open count and link to the list. (`test`)
- **AC-9**: a ticket's detail page shows the sender, the email, the linked order (a link to the admin order page), subject, the message as plain text with its line breaks (never rendered as HTML), status and times. A link to the customer appears only when the sender was logged in, never by matching the email. A guest ticket is labelled Guest with "email not verified" beside the address. A Reply by email button opens a `mailto:` to the sender with the subject `Re: [<ticket number>] <subject>`, encoded so any text is safe; it is disabled on an anonymised ticket. (`test`)
- **AC-10**: Close and Reopen move a ticket between `open` and `closed` through guarded updates (closing a closed ticket is 409), each audited with before and after values in the same transaction, like every admin write, and the list and the counts update. (`test`)
- **AC-11**: deleting a customer, from the admin or from their own account, anonymises every ticket linked to them or carrying their email in the same transaction: the email becomes the deleted placeholder, the subject and message become the deleted text, the customer link is kept, and an open ticket is closed. Ticket rows are locked after the customer row; the close succeeds even if an admin closed the ticket meanwhile; each anonymised ticket gets one `ticket.anonymised` audit row with the status before and after only. A ticket never blocks a deletion. (`test`)
- **AC-12**: the hourly maintenance sweeper anonymises closed tickets 90 days after they were closed, the same way as AC-11, in batches like the other purges, so a guest's data does not stay forever. The period is a named retention constant beside the others. (`test`)
- **AC-13**: the docs say what is new: the ticket table in `docs/data-model.md`, the tickets module and flow in `docs/architecture.md`, "Support tickets, one way" in the README's list of extras, and the 90 day ticket retention among the known limitations or decisions. Two way replies, attachments, assignment and SLAs go under production readiness. (`manual`)
- **AC-14**: format, lint, typecheck, test and build pass, and an e2e journey sends a ticket as a guest, sees the email in Mailpit, and closes the ticket as an admin. (`script` + `test`)

## Constraints

- Tickets are their own module in `server-core/src/modules`, refer to customers and orders by ID only, and reach them only through their exported services. The ownership check of a linked order is one function the orders module exports. Admin routes live in `modules/admin` under `/api/admin`, behind `AdminGuard`.
- Contracts (the form, the ticket, the list) are zod schemas in `packages/shared`, used by both sides.
- The customer side has no route to read tickets back: a ticket's contents are only ever shown to admins.
- No literal colours; the button and the form use the existing theme tokens and components, and meet WCAG AA.
- The existing `Email support@…` links stay as they are.

## Non goals

- Replies stored in the app, a customer view of their tickets, notifications to the customer when a ticket closes.
- Attachments, assignment to an admin, priorities, categories, SLAs.
- An email to the support address for every new ticket.
- The button in the admin area.

## Decisions

- **One way, answered by email**: a two way thread is a product of its own (inbox, unread states, notifications); `mailto:` gives a real reply with no new workflow.
- **Guests can send tickets**: the people who most need support (a suspended account, a lost order link) are often not logged in.
- **A guest's email is shown as not verified and never linked to an account**: anyone can type any address, so an admin must not take a guest ticket as coming from that customer.
- **The confirmation repeats none of the sender's text, and is capped per address**: without this the form would send chosen text to strangers.
- **The email of a logged in sender comes from the session**: otherwise a customer could file a ticket in someone else's name.
- **Deletion and a 90 day retention anonymise tickets**: the same rule as orders and outbox rows, so no personal data survives a deletion, and a guest, who has no account to delete, is covered by the retention.
- **Ticket numbers follow the order reference scheme with a `T-` prefix**: they are sent in emails and cannot change later, and the prefix tells them apart from orders.

## Left to the builder

The table and its indexes, how the form opens (dialog or sheet), where the counts come from, the confirmation wording, and whether the order page prefills its own order in the form. Log each non trivial choice in `reviews/decisions.md`.
