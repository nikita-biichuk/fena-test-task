# Account module

`modules/account/`. The logged in customer's own area, plus the rules the customer and the admin share. Owns no tables.

## Routes (`account.controller.ts`, `/api/account`, `CustomerGuard`; no route takes a customer ID)

| Route | Does |
| --- | --- |
| `GET /account` | The customer's details |
| `PATCH /account` | Edit name, delivery country, currency (strict schema; the email never changes) |
| `DELETE /account` | Delete, with the typed email in the body (422 `ACCOUNT_EMAIL_MISMATCH`) |
| `GET /account/overview` | Overview numbers |

## Services

| Service | Does |
| --- | --- |
| `AccountEditService` | The one edit rule for customer and admin edits: lock the customer `FOR UPDATE`, refuse a country or currency change while an order is pending (409 `CUSTOMER_HAS_PENDING_ORDER` with `pendingOrderId`), audit `customer.updated` with the actor |
| `AccountDeletionService` | Deletion by anonymisation, see [deletion.md](deletion.md) |
| `AccountOverviewService` | Paid orders (refunded included), spent per currency (paid minus completed refunds, never summed across currencies), open refunds, unexpired pending orders, five latest orders. Data from `CustomerOrdersService.overviewOf` and `CustomerRefundsService` |

## Why a region change is refused with a pending order

The order's prices are in the old currency and VAT; changing region mid payment would make the pay flow and the order disagree. Placement also re-checks the region under `FOR KEY SHARE` and answers 409 `CUSTOMER_CHANGED`.

## Tests

`test/integration/account-self-service.int.test.ts`, `account-deletion.int.test.ts`, `account-suspension.int.test.ts`.
