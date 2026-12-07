# 0008 part 9. Accounts: self service, suspension, deletion and the account area

**Parent**: [spec.md](spec.md)

Added after the engineer asked for accounts that the admin can suspend and delete, that the customer can edit and delete, a currency the customer can change, and an account area that is easy to reach and pleasant to use. Agreed with the engineer: deletion is anonymisation, a suspended login gets a notice email instead of a link, the currency is changed in Settings and in the header, and nothing here adds totals to lists.

## Acceptance criteria

### Account status

- **AC-33**: a customer is `active`, `suspended` or `deleted`. The admin customers list shows the status as a badge, can filter by it, and a deleted customer shows as "Deleted customer" and is read only (no edit, suspend or delete). (`test`)

### Suspension

- **AC-34**: an admin can suspend an active customer (a reason is required) and unsuspend a suspended one, each after an AlertDialog confirm, audited with before and after in the same transaction. Suspending ends every session of that customer in the same transaction. (`test`)
- **AC-35**: for a suspended customer:
  - a login link request answers exactly like any other email (same status, body and rate limits) and queues an `account_suspended` email instead of a link; no login token is created. `account_suspended` is a new admin editable template in the branded layout;
  - a link sent before the suspension shows "This account is suspended. Contact support." on the verify page and creates no session;
  - quoting at checkout, placing an order and paying are refused with 403 `ACCOUNT_SUSPENDED` and the neutral text "This account can't place orders. Contact support." (also for a guest checkout with that email; checkout already reveals whether an email has an account, as the brief requires, and stays rate limited);
  - an order already waiting for payment expires as usual; an open refund continues for the admin. (`test`)

### Self service

- **AC-36**: the account Settings page lets the customer change their name, delivery country and currency, with the same rule as the admin edit (country and currency are refused with 409 `CUSTOMER_HAS_PENDING_ORDER` while an order waits for payment, shown as a clear message with a link to that order). Each change is audited with the customer as the actor. The email shows read only with "Contact support to change your email". (`test`)
- **AC-37**: a logged in customer can switch their currency from the header (£ or €), after a confirm ("Your next orders will be in euros"), which saves it to the account; the delivery country only changes in Settings. With an order waiting for payment the switch is refused with the same message as AC-36. The cart and checkout re-quote after a switch. Guests keep today's region picker. Each order keeps the currency it was placed in. (`test`)
- **AC-37a**: guests and logged in customers use the same "Shop in" menu in the header (a globe with the country and currency symbol). A guest picks a region; a customer picks pounds or euros, with the same confirm as AC-37, and the menu links to Settings for the delivery country. (`test` + `verify`)

### Deletion

- **AC-38**: the customer (Settings, a danger zone section) and an admin can delete an account. Deletion anonymises:
  - the customer row: name "Deleted customer", email a unique placeholder that can never receive mail, status `deleted`;
  - the email snapshot on that customer's orders, and the recipient and stored bodies of their email outbox rows;
  - every session ends and every coupon assignment is removed.

  Kept for the books: orders, lines, payments, refunds, their amounts and the counters. Deletion is refused with 409 while an order waits for payment or a refund is not finished (not yet `refunded` or `rejected`). The customer confirms by typing their email in an AlertDialog; the admin confirms in an AlertDialog. The audit row of a deletion holds no personal values; earlier audit rows keep theirs (the audit log is append only, a documented limitation). After a self deletion the customer is logged out and lands on the shop with a toast. A login request for the old email is answered like any unknown email. (`test`)

### Account area

- **AC-39**: a logged in customer reaches every account page in one click: the header shows Account and Orders links (the profile menu may stay for Log out and theme). The account area has a side nav on wide screens and a scrollable tab bar on small ones (sidebar tokens): Overview, Orders, Payments, Refunds, Settings. `/account` opens Overview; the old read only info page is replaced by Settings (an old path redirects). (`test` + `verify`)
- **AC-40**: Overview shows a greeting with the customer's name; cards for paid orders, amount spent per currency (paid minus refunded, never summed across currencies) and open refunds; a banner for each order waiting for payment, with its countdown and a Pay link; the five latest orders with status badges; and, for a customer with no orders, an empty state that links to the shop. It loads with skeletons and fails with the retry state (AC-25), and reads only the customer's own data. (`test` + `verify`)

## Non goals

- A customer changing their own email, an admin creating customers, restoring a deleted account, suspending admins, a hard delete, choosing a currency per order.

## Decisions

- **Deletion anonymises, it does not delete rows**: orders and payments are financial records that must be kept; personal data goes, amounts stay.
- **A suspended login gets a notice email, not a link**: the page answers the same for every email so nobody can probe accounts, and no working token ever exists for a blocked account.
- **The currency is the customer's, changed in Settings or the header**: the brief gives each customer one `orderCurrency`; a per order choice would break that rule, and each order already snapshots its currency.

## Left to the builder

The status column and placeholder email shape, the endpoints of the account Settings and Overview, the Overview layout, and where the admin suspend and delete actions sit.
