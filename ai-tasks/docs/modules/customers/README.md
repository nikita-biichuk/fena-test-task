# Customers module

`modules/customers/`. The customer record and its lifecycle. Table: `customers`. There is no sign up: customers come from the seed or an admin.

## The record

| Column | Notes |
| --- | --- |
| `email` | Unique, lower case. A deleted account holds `deleted-<id>@deleted.invalid` |
| `delivery_country` | `GB` or `IE`; decides VAT |
| `order_currency` | `GBP` or `EUR`; decides prices |
| `status` | `active`, `suspended`, `deleted` |
| `suspended_at`, `suspension_reason` | Set exactly while suspended (a check constraint keeps them in step) |
| `completed_orders_count`, `abandoned_orders_count` | Counters bumped by payment and expiry; not changed by refunds |

## Services

| Service | Does |
| --- | --- |
| `CustomersService` (`customers.service.ts`) | Reads (`findByEmail`, `findManyByEmails` skip deleted rows), `lockForLogin` (`FOR KEY SHARE`) |
| `CustomerLifecycleService` (`customer-lifecycle.service.ts`) | `suspend`, `unsuspend` (guarded updates, audit with before and after), `applyEdit` for admin edits |
| `domain/ordering.ts` | `orderingRefusal`: the one rule saying whether a customer may quote, place or pay |

## Suspension

- `POST /api/admin/customers/:id/suspend` (reason required) and `/unsuspend`, in `modules/admin/catalog/admin-customers.service.ts`.
- Suspend = guarded status update + `SessionService.revokeAll` in one transaction + audit `customer.suspended`.
- A suspended customer gets 403 `ACCOUNT_SUSPENDED` (neutral text, no reason) on quote (`ShopperService`, also for a guest using that email), placement (after the customer lock) and pay (before the idempotency claim).
- Pending orders still expire; open refunds go on.
- Login: see [../auth/](../auth/).

## Deletion

Owned by the account module: [../account/deletion.md](../account/deletion.md).

## Rules

- Other modules store `customer_id` as a plain ID and call this module's service.
- A deleted account is read only: edit, suspend, unsuspend and delete answer 409 `CUSTOMER_DELETED`.
- A deleted account's real address is free for a new account.
