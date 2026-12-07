# 0008 part 10. Admin cross links with filters

**Parent**: [spec.md](spec.md)

Added after the engineer asked that every number and reference in the admin panel lead somewhere useful: clicking a customer's orders opens the orders list already filtered to that customer, and the same everywhere else. Today most admin tables are dead ends (the customers table links nowhere), and the orders, transactions and refunds lists cannot be filtered by customer at all.

## Acceptance criteria

### New list filters

- **AC-42**: the admin lists accept these extra filters, each on top of the existing filters, sort and cursor paging (a cursor of another filter is 400 `INVALID_CURSOR`, as today), each served by an index (no sequential scan of the big tables), each validated in `packages/shared`:
  - orders: `customerId`, `couponId` (orders that redeemed it, any redemption status), `productId` (orders with a line of it);
  - transactions (payment attempts): `customerId`, `orderId`;
  - refunds: `customerId`, `orderId`;
  - customers: `id` (one customer, so a link can open the customers list on just that row);
  - audit log: already has `targetType` with `targetId` and `actorId`, so nothing new. (`test`: an integration test per new filter, including a cursor walk and the `INVALID_CURSOR` case)

### Active filters show and clear

- **AC-43**: an ID filter in the URL shows as a removable chip above the list, naming the thing, never only a raw UUID: "Customer: Grace Thompson (grace@…)", "Order: 3F2A9C1B", "Coupon: WELCOME10", "Product: Oak Coffee Table". The chip's remove button ("Remove customer filter") clears that filter and goes back to the first page; the other filters stay. An ID that does not exist shows "Customer: not found" with the same remove button, and the list shows its empty state. Every ID filter survives Back and reload, since it lives in the URL like the other filters. (`test`)

### The link map

- **AC-44**: every reference in an admin table or detail page is a link to the most useful filtered view, as below. A link to a list carries the filter in the URL, so the list opens already filtered and its chip shows (AC-43). (`test` per row + `verify`)

| Where | What is shown | Links to |
|---|---|---|
| Customers table | completed orders count | orders, `customerId` + status paid |
| Customers table | abandoned orders count | orders, `customerId` + status expired |
| Customers table | row actions | View orders, View payments, View refunds, View history (orders, transactions, refunds, audit log by `targetType=customer`), next to the existing edit, suspend and delete |
| Orders table, transactions table, refunds queue, coupon redemptions | an order number | the order detail page |
| Orders table, transactions table, refunds queue, coupon redemptions, order detail | the customer (name or email) | the customers list on that one customer (`id`), whose row has the actions above |
| Order detail | payment attempts section | "All payments of this order": transactions, `orderId` |
| Order detail | refund | the refunds queue, `orderId` (replaces today's link by status) |
| Order detail | coupon code | the coupon detail page |
| Order detail | a product line | the products list on that product (search by its name is fine) |
| Order detail | header | "Customer's other orders": orders, `customerId` |
| Coupons table and coupon detail | consumed or reserved redemptions count | orders, `couponId` |
| Products table | row action | View orders: orders, `productId` |
| Audit log | a target (order, coupon, customer, product, refund) | that target's page: order detail, coupon detail, the customers list on that customer, the products list on that product, the refunds queue by `orderId` of the refund's order (or the order detail) |
| Audit log | an admin or customer actor | the audit log filtered by `actorId` |
| Failed emails | the recipient | the customers list on that customer when the email belongs to a known customer (else plain text) |
| Dashboard | each count by status, refunds, failed emails | the matching list with that status and the dashboard's date range where the list has dates |

- **AC-45**: links look and behave like links: real anchors (`<a href>`, so open in a new tab and copy link work), visible focus, an accessible name that says where they go when the visible text is only a number ("12 completed orders of Grace Thompson"), and a count of zero is plain text, not a link. Row actions sit in the row's existing actions menu or a "More" menu, never as a wall of buttons. (`test` + `verify`)

## Non goals

- A customer detail page (the customers list filtered to one customer plays that role), new admin list pages, filter combinations beyond those listed, saved views.

## Decisions

- **Filter by ID, show the name**: an email or name can change, or be anonymised on deletion; an ID cannot, so links stay right, and the chip resolves the name for people.
- **Lists, not a new customer page**: the brief asks for lists with filters; a filtered list reuses the paging, sort and empty states that already work.

## Left to the builder

The chip component and its name lookup (an existing read endpoint per kind is fine), the index shapes, the URL parameter names beyond those above, where each link sits inside its cell, the dashboard link details, and the wording of accessible names.
