# Order reads, lists, timeline, reorder

## Who may read an order (`access/`)

`OrderAccessService` (internal to orders, not exported):
- a customer reads their own orders (another customer's is 404);
- a guest reads one order with the private token (`X-Order-Token`, compared by hash); a wrong token is 404;
- routes use `OptionalSessionGuard` so both work on the same path.

## My orders (`GET /api/orders`)

`OrderListingRepository.listForCustomer`, cursor paged (`keysetPage`, scope `orders.mine`, sort `createdAt` desc, the customer ID bound as a filter). Optional `search` (`customerOrderListQuerySchema`, trimmed, max 100):
- start of the order number: `id::text ilike 'text%'`;
- part of a product name on a line: `exists (select 1 from order_lines ... ilike '%text%')`, wildcards escaped;
- on top of `orders_customer_created_idx`; the search is part of the cursor's filter hash.

Used by the account Orders page and the ticket form's order combobox.

## Admin lists (`listing/orders-admin.service.ts`)

`GET /api/admin/orders` with `cursor`, `limit`, `sort`, `dir` and filters: status (including `completed` = paid or refunded), `customerId`, `couponId`, `productId`, `from`/`to`/`tz` (whole days in the browser's zone), search by full ID or the 8 character number (primary key). Each filter has an index ending with `id`; `cursor-paging-plans.int.test.ts` proves no sequential scan.

## A customer's orders for other modules (`account/customer-orders.service.ts`)

| Method | For |
| --- | --- |
| `overviewOf` | Account overview |
| `lockAll` | Account deletion (`FOR NO KEY UPDATE`, ascending) |
| `assertOwnedBy` | Tickets: is this order the customer's (404 if not) |

## Order number

`orderReference(id)` in shared: the first 8 characters of the UUID, upper case. Tickets use `T-` plus the same scheme.

## Timeline (`timeline/`, `domain/timeline.ts`)

Built from audit rows through a whitelist of fields. A new audit action that should show on the timeline needs a case in `domain/timeline.ts`. `notification.email_sent` rows carry `emailType` so the confirmation can be told apart.

## Reorder (`reorder/order-reorder.service.ts`)

Answers only a cart plan, never places an order: an expired order is "reordered", a paid or refunded one "bought again", a pending one is 409 `ORDER_STILL_PENDING`. Checkout then places a fresh order at today's prices.
