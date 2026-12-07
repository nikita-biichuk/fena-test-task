# Placement and pricing

## Checkout lookup and shopper

- `POST /api/checkout/customer`: the brief requires refusing an unknown email (404 `CUSTOMER_NOT_FOUND`). Guest email checks (lookup, guest quote, guest order) are rate limited per IP (`domain/checkout-limits.ts`); an unknown email always costs the strict 10 a minute budget.
- `ShopperService` decides who is shopping: a logged in customer (their own country and currency) or a guest with an email of an existing customer. It refuses a suspended customer (403 `ACCOUNT_SUSPENDED`, also for a guest using that email) through `orderingRefusal`.

## Pricing (`domain/pricing.ts`, `domain/quote.ts`)

Pure functions, unit tested. Rules:

1. Unit price comes from the product's price in the customer's currency (minor units).
2. Line subtotal = unit price × quantity.
3. Coupon discount (percentage) applied per eligible line, before VAT; a category coupon only touches lines in its category.
4. Net = subtotal − discount; VAT per line on the net, at the rate of the delivery country (`settings.vatRates`, GB 20, IE 23).
5. Each line rounded half up (helpers in `packages/shared/src/common/money.ts`).
6. Order totals are sums of the line amounts (so a discount can differ by a penny from `pct × subtotal`; accepted).

Quantity per line is capped by `maxQuantityPerLine` (setting). `POST /orders/quote` runs the same pricing without saving.

## Placing (`orders.service.ts` → `placement/order-placement.service.ts`)

`OrdersService.place` wraps everything in `IdempotencyService.execute` (endpoint `orders.place`, scoped to the customer). The stored answer holds no private token; a replay gets a new one.

Inside one transaction (`OrderPlacementService.commit`):

1. Read settings first (before the transaction opens).
2. Lock products in ascending ID order (`CatalogService.lockForOrder`), check availability and stock.
3. Lock and validate the coupon (`CouponsService.use`, `lock: true` only with `max_redemptions`), create a `held` redemption.
4. Price with `OrderPricingService`.
5. Insert the order and lines with snapshots (`order-records.ts`): prices, discount, VAT rate, totals, currency, delivery country, product name, category, icon, `coupon_id`, `customer_email`.
6. Decrement stock.
7. `expires_at = clock_timestamp() + orderExpiryMinutes` (database clock at the insert, after the locks).
8. Lock the customer `FOR KEY SHARE` last; refuse a suspended (403) or deleted / region changed (409 `CUSTOMER_CHANGED`) customer.
9. Audit `order.created`.

After commit: `OrderExpiryScheduler` adds the delayed `order-expiry` job (`jobId` = order ID, delay from the database clock).

## Guest access token

A guest's order gets a random private token; only its SHA-256 hash is stored (`orders.access_token_hash`). The web app keeps it in the URL fragment (`/orders/:id#token=`) and sends it as `X-Order-Token`. A replayed placement replaces the hash (the first answer was lost, so nobody holds the first link).

## Tests

`test/integration/orders.int.test.ts`, `src/modules/orders/domain/*.test.ts`, the shopper e2e journey.
