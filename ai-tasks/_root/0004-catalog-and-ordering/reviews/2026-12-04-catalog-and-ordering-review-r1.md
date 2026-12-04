# Review, HEAD (5cd1628 feat: add catalog, cart and order creation), 2026-12-04

**Reviewed by**: claude-opus-5-5 (author model not recorded in the commit)
**Scope**: 131 files, branch vs main (merge base 9a278ee)
**Verdict**: Changes requested

## Summary

The change adds the catalog list, a browser cart, the guest email lookup, server side quotes with a fingerprint, order placement with stock and coupon reservation, the private order link, and "My orders", plus the shop pages. The money core is solid: pricing is pure integer domain code (BigInt half up, discount before VAT, per line rounding, totals as sums), snapshots are complete and protected by CHECK constraints, products are locked in ascending ID order before the coupon row, and real parallel HTTP tests prove the last unit, the last redemption, backorder and the no deadlock case. All five CI gates pass locally (412 tests, lint, Steiger, typecheck, format). The one contract gap is AC-5's "currency or country differs" notice, which only compares the country; the rest are minors around stored email, an admin path that contradicts D-6, a stock cap that contradicts D-11, and a test that proves less than its name says.

## Major

### 🟠 AC-5 notice ignores a currency mismatch, `apps/web/src/pages/checkout/ui/checkout-page.tsx:90`

**Status**: fixed (the checkout notice now fires on a country or a currency difference and names both; `shop.test.tsx` covers a same country, different currency customer and the no notice case)

**Problem**: `regionChanged` is `identity.deliveryCountry !== shopper.country`. A customer's `orderCurrency` and `deliveryCountry` are independent (brief 6.1, separate CHECKs in `customers.schema.ts`, and spec 7 lets admins edit each). A guest browsing GB/£ who enters the email of a GB customer paying in EUR is re-quoted in euros with no notice.
**Why it matters**: AC-5 says "If the customer's currency **or** country differs from what the guest was shown, the UI says so". The breakdown silently switches from £ to €, which is the exact surprise the notice exists to prevent. The alert text also names only the country.
**Suggested fix**: compare both (`identity.orderCurrency !== shopper.currency || identity.deliveryCountry !== shopper.country`), make the copy name whichever changed, and add a `shop.test.tsx` case for a same country, different currency customer.

## Minor

### 🟡 A logged in customer's order stores whatever email the body carries, `packages/server-core/src/modules/orders/orders.service.ts:134`

**Status**: fixed (`orders.service.ts` stores `customer.email`; an integration test sends a foreign body email on a session order and asserts the stored one; D-6 notes it)

**Problem**: `customerEmail: normalizeEmail(request.email ?? customer.email)`. When a session decides the customer (`customerForOrder` ignores `email` for a principal), a body `email` is still written to `orders.customer_email` and shown on the order page ("Placed ... for <email>").
**Why it matters**: AC-7's "the customer email it was placed with" becomes an arbitrary address on a session order, and spec 5's confirmation email will likely read this column, so a customer could aim order emails at any address. The web does not send it, so it takes a crafted request.
**Suggested fix**: use `principal ? customer.email : normalizeEmail(request.email)` (or always `customer.email`, which is already normalized and equal for guests), and extend "records a logged in customer as the actor" to send a foreign email and assert the stored one.

### 🟡 An admin can quote with an email, contrary to D-6, `packages/server-core/src/modules/orders/shopper.service.ts:77`

**Status**: fixed (`shopperForQuote` throws `ForbiddenError` for an admin with an email, matching D-6; added to the admin quote integration test)

**Problem**: `shopperForQuote` drops an admin principal and then takes the `input.email` branch, so `POST /api/orders/quote` with an admin cookie and an email returns a full customer quote (and accepts a coupon). D-6 says "An admin cannot quote with an email or place an order (403)". The test "gives an admin a preview only" checks only the no email and country cases.
**Why it matters**: the code and the logged decision disagree; admins also get an extra path to probe customer emails and coupon holdings.
**Suggested fix**: throw `ForbiddenError` when `principal?.kind === 'admin' && input.email`, and add that request to the existing admin test. Or, if the code is the intended behavior, amend D-6.

### 🟡 The cart caps a sell out of stock product at its current stock, `apps/web/src/entities/product/lib/limits.ts:8`

**Status**: fixed (`productListItemSchema` gains `allowSellingWhenOutOfStock`, `maxAddable` caps on it; tests in `limits.test.ts` and `listing.test.ts`; D-11 updated)

**Problem**: `maxAddable` treats a product as uncapped only when `stockStatus === 'backorder'`, which `stockStatusOf` returns only at `inStock <= 0`. A product with `allowSellingWhenOutOfStock` and 3 units left is capped at 3.
**Why it matters**: D-11 says "The cart limit for a product is the per line setting and, unless it can be sold out of stock, its units in stock." The server would accept more, so the browser refuses a valid cart. `limits.test.ts` does not cover this case.
**Suggested fix**: expose whether the product can be sold out of stock on `productListItemSchema` (a boolean, or a separate `orderable` limit computed on the server) and cap on that, with a test for "allow selling, stock 3, limit 99 → 99".

### 🟡 The "all or nothing" test never reaches a partial reservation, `packages/server-core/src/integration/orders.int.test.ts:825`

**Status**: fixed (the old test is renamed to the pre check it proves, with a coupon assertion scoped to the code; a new test makes the redemption insert fail via a Postgres trigger after stock, order and lines are written and asserts stock, orders and lines are rolled back and the same cart places afterwards)

**Problem**: the test says "a later line out of stock undoes the earlier reservation and the coupon". `prepare` runs `hasStockFor` on every locked row before any `reserveStock`, so the 409 is thrown before anything is written; no rollback is exercised. The coupon assertion at line 849 compares `count(*)` with a filter that matches every legal status, so it is always true.
**Why it matters**: the test reads as proof of transactional rollback but proves only the pre check. The guarded `UPDATE` failure branch (`orders.service.ts:128`) has no test.
**Suggested fix**: rename the test to what it proves, replace the coupon assertion with "no redemption for this coupon" (`where coupon_id = ...`), and, if rollback after a write should be proven, make a step after `reserveStock` fail (for example a CHECK violation on the order insert in a test only setup, or a service level test with a coupon `reserve` that throws) and assert the stock is back.

### 🟡 A VAT rate with more than two decimals is priced and stored differently, `packages/shared/src/settings.ts:3`

**Status**: fixed (`vatPercent` refuses more than two decimals; test in `contracts.test.ts`; logged as D-18)

**Problem**: `vatPercent` accepts any decimal. `vatOf` uses `Math.round(rate * 100)` (12.345 becomes 1234 hundredths, because `12.345 * 100` is 1234.4999...), while `orders.vat_rate_percent` is `numeric(5,2)` and Postgres stores 12.35. The quote and fingerprint carry 12.345.
**Why it matters**: the stored rate on the order would not be the rate its VAT was computed with, which breaks the "snapshots match what was charged" rule for receipts and refunds. Unreachable with today's defaults, reachable once spec 7's settings page exists.
**Suggested fix**: restrict `vatPercent` to two decimals (`multipleOf(0.01)` or a refine on `Math.round(x * 100) === x * 100` with a tolerance) so the setting, the arithmetic and the column agree.

### 🟡 The quote endpoint reveals which coupons a customer holds, unlogged, `packages/server-core/src/modules/coupons/domain/coupon-rules.ts:39`

**Status**: fixed (recommended option: accepted and logged in D-8 as a consequence of the email only checkout; no code change)

**Problem**: AC-4 keeps coupons out of the lookup, but `POST /api/orders/quote` with any customer's email and a known code (the seed codes are public) answers 200 or `COUPON_NOT_ASSIGNED`, so anyone with an email can list that customer's coupons, 60 times a minute per IP.
**Why it matters**: it follows from the email only checkout the brief requires, and D-8 accepts probing whether a known email exists, but not this. A reader of the decisions would assume coupons never leak.
**Suggested fix**: add it to D-8 as an accepted consequence (the same person can already place an order with that coupon), or answer `COUPON_UNKNOWN` for "not assigned" to a guest who is not logged in.

## Nits

- ⚪ `apps/web/src/pages/order-detail/ui/order-detail-page.tsx:93`, a long email in "Placed ... for <email>" has no `break-all` (checkout has one), so a long address can overflow at 375px (AC-14). **Status**: fixed (email wrapped in `break-all`)
- ⚪ `apps/web/src/pages/checkout/ui/checkout-page.tsx:70`, `setState` during render to drop a refused coupon works but is fragile; a `useEffect` on `quote.error` or handling it in the query's error path is clearer. **Status**: skipped (setState during render is React's documented pattern for state derived from a query, and it is covered by the existing coupon test; a useEffect would add a render with the stale coupon)
- ⚪ `apps/web/src/pages/checkout/ui/checkout-page.tsx:115`, after a 422 coupon refusal on place, the cached quote still shows the discount; invalidating the quote (or dropping the coupon as the quote path does) would save a second failed click. **Status**: fixed (a coupon refusal on place now drops the coupon so the quote is re-priced without it; web test added)
- ⚪ `apps/web/src/pages/checkout/ui/checkout-page.tsx:5`, `COUPON_ERROR_CODES` and `CustomerLookupResponse`/`QuoteRequest` come straight from `@fena-test-task/shared`; the web rule is contracts through the entity's `model` (the entity already re-exports `COUPON_ERROR_CODES`). **Status**: fixed (`COUPON_ERROR_CODES` and `QuoteRequest` now come from `@/entities/order`; `CustomerLookupResponse` stays from shared because no entity owns the lookup contract, as `email-step.tsx` and the lookup mutation also do)
- ⚪ `packages/server-core/src/modules/coupons/coupons.seed.ts:84`, reseeding overwrites `expires_at` and `max_redemptions`, so it will undo an admin's coupon edits from spec 7 (settings and templates deliberately do not). **Status**: fixed (the conflict update is a no op, so a reseed keeps admin edits; D-3 updated)
- ⚪ `packages/server-core/src/modules/orders/domain/fingerprint.ts:23`, lines do not include the category, so a category swap that moves a category discount between two equally priced lines keeps the same hash; the total is unchanged, so only the per line split differs. **Status**: skipped (the total, discount and every unit price stay in the hash, so only a per line split can differ; changing the hash input is a contract change with no money at risk)

## Strengths

- Pricing is exact and well placed: BigInt `mulDivHalfUp`, rates in hundredths, discount then VAT per line, totals as sums, and CHECK constraints that make `net = subtotal - discount`, `total = net + vat` and `subtotal = unit x quantity` true in the database.
- Concurrency is proven, not claimed: real parallel HTTP requests for the last unit (three rounds), eight buyers for three units, backorder going negative, the last coupon redemption, opposite cart orders with no deadlock, and a test that holds the lower ID's lock from outside to show the higher row is not taken first.
- The fingerprint covers what AC-8 lists, is order independent, and the "changed price plus dropped coupon, same total" case is tested end to end with a 409 that carries the fresh quote.
- The private token is 32 random bytes, stored as SHA-256, compared in constant time, sent in a fragment and a header (never a query string or a log line, since the request serializer drops headers), and every failure mode is a 404.
- Settings are read before the transaction (D-9) and `expires_at` and `serverTime` come from the database clock, so the countdown and the future expiry job share one clock.
- The web never computes a price: every amount on the cart, checkout and order pages comes from a server quote or order and is only formatted.

## Test coverage

Gates run locally: `pnpm test` (44 files, 412 tests) passes with Testcontainers, and `lint` (ESLint and Steiger), `typecheck` and `format:check` pass.

Covered: AC-1, AC-2 (server list and web picker, reload), AC-3 (cart store, stepper, reload, count), AC-4 (404 text, response shape with a leak check, 10 per IP with `Retry-After`, audit without the address, unknown email budget shared with the quote), AC-5 server side (GBP/GB, EUR/IE, settings VAT, per line half up, the penny difference) and the web notice for a country change, AC-6 (all five reasons plus seed coupons), AC-7 (status, `expires_at` from the setting at that moment, snapshots, email, stock, `reserved` redemption, client prices ignored, audit), AC-8 (409 with fresh quote, nothing created, confirm again, price plus dropped coupon), AC-9 (all three races and deadlock order), AC-10, AC-11 (token, wrong or missing token, query string token, owner session, admin 404, server time countdown in the web), AC-12, AC-13 (unit tests for both currencies and rates, discount before VAT, half up, category coupon). AC-14 is a `verify` criterion and not test proven.

Gaps: a currency only mismatch notice (AC-5, see Major), an admin quote with an email (D-6), a logged in order with a foreign email in the body, a sell out of stock product with positive stock in `maxAddable`, and rollback after a partial reservation (the test that claims it stops before any write).
