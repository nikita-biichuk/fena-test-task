### D-1 Money helpers live in `packages/shared`, order pricing in `orders/domain`
Chosen: `shared/money.ts` holds the small exact helpers (`mulDivHalfUp` with BigInt, `vatOf`, `addVat`, `priceIn`, `formatMoney`). `orders/domain/pricing.ts` owns the order rules: per line subtotal, discount (half up) taken first, VAT on the net (half up), totals as sums of lines. The product list in `catalog` calls `addVat` for the VAT inclusive unit price. VAT rates are turned into hundredths of a percent, so a rate like 12.5 stays exact.
Alternative: everything in `orders/domain`, with `catalog` importing orders.
Why: `orders` already imports `catalog`, so catalog importing orders would be a cycle. The web app also needs to format money, and the root rules say money helpers live in shared. The web never computes a price.
By: develop

### D-2 Order payment status column and shape of the tables
Chosen: `orders.payment_status` (`pending | paid | expired`, CHECK), amounts as `bigint` (read as numbers, guarded to safe integers), the VAT rate as `numeric(5,2)`, the coupon snapshot as three columns (code, percentage, category), the private token as `orders.access_token_hash` (unique), `order_lines` with a `position` column so lines keep cart order. CHECK constraints make `net = subtotal - discount`, `total = net + vat` and `subtotal = unit price x quantity` true in the database. No foreign keys across modules (customer and product are plain IDs), as in the auth module.
Alternative: a separate token table, integer amounts, a foreign key to customers and products.
Why: one hash column is all the spec's token needs. `bigint` keeps a large cart times a large price from overflowing 32 bits. Cross module foreign keys would force importing another module's schema.
By: develop

### D-3 Coupon tables, expiry as a timestamp
Chosen: `coupons` (code stored upper case, percentage 1 to 100, `category`, `expires_at`, `max_redemptions`), `customer_coupons`, `coupon_redemptions` (one per order, `reserved | consumed | released`). `reserved` and `consumed` count against the maximum. Expiry is judged by the database clock. The brief's `expired: boolean` becomes `expires_at`, so admins can expire a coupon in spec 7 by setting it to now. The seed assigns coupons to the seed customers through `findCustomerIdsByEmail`, wired in `src/cli/seeds.ts`; `OLD25` expired in 2020. New script `pnpm db:seed:coupons`. Reseeding never overwrites an existing coupon's fields (the conflict update is a no op), so a coupon edited by an admin keeps its edits, like settings and templates (r1 review).
Alternative: keep a boolean `expired`.
Why: matches `docs/initial-decisions.md` ("expiry"), and a timestamp needs no job to flip a flag.
By: develop

### D-4 Coupon refusal order: not assigned before expired
Chosen: unknown, not assigned, expired, no matching line, no redemptions left (in that order), each its own 422 code (`COUPON_UNKNOWN`, `COUPON_NOT_ASSIGNED`, `COUPON_EXPIRED`, `COUPON_NO_MATCHING_LINES`, `COUPON_EXHAUSTED`).
Alternative: check expiry first.
Why: someone who does not hold a coupon should learn nothing else about it (that it is expired or used up).
By: develop

### D-5 A refused coupon fails the whole request; it is never dropped silently
Chosen: a quote or order that names a coupon the server refuses returns 422 with the reason. When the last redemption is raced for, the loser gets 422 `COUPON_EXHAUSTED` and no order. Not a fallback order without the discount.
Alternative: place the order without the discount.
Why: the customer confirmed a price with the discount. Placing a different price would break the fingerprint promise (AC-8).
By: develop

### D-6 Endpoints and payloads
Chosen: `GET /api/products?country=GB|IE`, `POST /api/checkout/customer` (email lookup), `POST /api/orders/quote`, `POST /api/orders` (201 with the order and the private token), `GET /api/orders` (My orders, latest 50 with `hasMore`), `GET /api/orders/:id`. A logged in customer's session decides everything; a guest sends an email, or only a `country` for a price preview with no coupon, which the cart page uses so every price shown comes from the server. Stock and price problems are 409 `OUT_OF_STOCK` and 422 `PRICE_UNAVAILABLE`, both naming the product; a changed quote is 409 `QUOTE_CHANGED` carrying the fresh quote. A guest or admin session on the product list is treated as a guest. An admin cannot quote with an email or place an order (403); an admin can use the country preview. A logged in customer's order always stores that customer's own email; an `email` in the body is ignored (r1 review).
Alternative: a separate preview endpoint; quote only after the email step.
Why: one endpoint with three ways to identify the shopper keeps the web code small, and the cart total needs no client arithmetic.
By: develop

### D-7 The private order token travels in the URL fragment and an `X-Order-Token` header
Chosen: after placing an order a guest is sent to `/orders/<id>#token=<token>`. The page reads the fragment and sends the token as the `X-Order-Token` header. A token in the query string is ignored (404). The token is 32 random bytes, base64url; only its SHA-256 hash is stored, compared in constant time. A wrong token, a missing token with no owner session, another customer's order and an unparseable ID are all 404. Logged in customers get no token in their URL; their session opens the order.
Alternative: `?token=` in the query string.
Why: same reasoning as the login link in spec 3 (D-3): a fragment never reaches a server log or a Referer header, and a header never lands in an access log.
By: develop

### D-8 Rate limits of the guest checkout (the coupon leak is closed by D-20)
Chosen: email lookup 10 per IP per minute (AC-4). A guest quote (60 a minute) and a guest order (20 a minute) also name an email, so each also charges the strict lookup budget when the email turns out to be unknown. Unknown email attempts are audited as `customer.lookup_failed` (failure, anonymous, IP and step, never the address).
Alternative: only limit the lookup endpoint.
Why: otherwise quote and order would be an unlimited way to ask "is this email a customer?". A known email can still be probed 60 times a minute through quote; accepted, since the brief requires email only checkout. The same quote with a coupon code also answers whether that customer holds the coupon (200 or `COUPON_NOT_ASSIGNED`); accepted for the same reason: whoever knows the email can already place an order with that coupon, and refusing "not assigned" differently would only hide it from the quote, not from the order. The lookup itself never reveals coupons (AC-4). (r1 review, by develop)
By: develop

### D-9 Locking, order of work and the settings read
Chosen: `place` runs in one transaction: lock products in ascending ID order (`SELECT ... ORDER BY id FOR UPDATE`), then the coupon row, then price again from the stored rows, compare the fingerprint, reserve stock with a guarded `UPDATE` (so stock cannot drop below zero unless selling out of stock is allowed), write the order, the lines, the redemption and the audit row. Settings are read before the transaction opens, because a settings reload takes its own pool connection and many transactions waiting on the pool would starve it. `expires_at` is set from the database clock (`now() + orderExpiryMinutes`), and `serverTime` also comes from the database, so the countdown uses one clock. The stock check comes before the fingerprint check, so "sold out" wins over "price changed".
Alternative: optimistic stock counters with retries; settings read inside the transaction.
Why: row locks are simple and correct at this scale (spec Rationale). Concurrency tests prove one winner for the last unit and for the last redemption, and opposite cart orders do not deadlock.
By: develop

### D-10 Quote fingerprint
Chosen: SHA-256 of a canonical JSON array: a version tag, currency, country, VAT rate, coupon code, the lines sorted by product ID (product, quantity, unit price) and the discount and total. Stock is not part of it.
Alternative: hash the total only, or hash the whole response.
Why: AC-8 lists exactly these fields. Sorting makes cart order irrelevant. A changed price plus a dropped coupon that yields the same total gets a different hash (tested).
By: develop

### D-11 Catalog list shape and stock wording
Chosen: the list returns one item per product with `unitPriceMinor` (VAT inclusive, half up, `null` when not sold in that currency), `stockStatus` (`in_stock`, `low_stock` at 5 or fewer, `out_of_stock`, `backorder`), `inStock` (never below zero), `available` and the reason. It also returns the currency, country, VAT rate and `maxQuantityPerLine`. The cart limit for a product is the per line setting and, unless it can be sold out of stock, its units in stock. "Can be sold out of stock" is the list item's `allowSellingWhenOutOfStock` boolean, not the `backorder` status (which only shows at zero units), so a product with 3 units left that allows overselling is capped by the per line setting only (r1 review).
Alternative: expose raw price lists and let the client compute.
Why: AC-1 wants the VAT inclusive price rounded half up on the server, and the constraint forbids pricing in the browser.
By: develop

### D-12 The cart is a `localStorage` list of product and quantity
Chosen: key `fena.cart.v1`, validated with a shared schema on read (bad data is ignored), at most 50 lines. The guest's region is `fena.region`. Both survive a reload and follow other tabs. If storage is blocked they still work for the page view. Logging in or out does not clear the cart; placing an order does.
Alternative: a server side cart.
Why: spec decision ("Cart in browser storage"). The shared `createLocalStore` helper keeps the two stores identical.
By: develop

### D-13 Visual direction of the shop pages
Chosen: the existing neutral shadcn theme, tokens only, same type and radius as the login pages. Product cards have a category icon tile (armchair, chip, package), a stock badge with an icon, the price large with "incl. VAT", and one add button. Cart and checkout are two columns on large screens (list and a sticky summary) and one column on a phone. The header gets a cart link with a count, a region picker (guests only) and, below `sm`, hides the Products link so 375px never overflows. The order page has the lines, the totals, a large `mm:ss` timer and, for guests, a card that explains the private link with a copy button. Verified in a real browser at 375px and 1280px: no horizontal scroll. Invented copy for review: the hero line "Furniture and electronics, delivered to the UK and Ireland", empty state texts, the notice "These prices are for your account", "Payment opens here in the next update".
Alternative: a bolder storefront look.
Why: the spec says a polished page on the current shadcn theme, the brief says visual design is not a priority, and the login pages set the tone.
By: develop

### D-14 Countdown and refresh
Chosen: the order response carries `serverTime`. The page keeps the difference between it and the browser time at the moment the answer arrived, so a wrong browser clock cancels out. It ticks every second and rereads the order every 5 seconds while it is pending (so a status change from spec 5 shows up without a reload). At zero it says the time to pay is up and waits for the status.
Alternative: trust the browser clock; poll once a second.
Why: AC-11 asks for a countdown based on server time.
By: develop

### D-15 Web structure for the new pages
Chosen: entities `cart`, `product`, `order` (reads, presentational pieces) and the guest region in `session`; pages `products`, `cart`, `checkout`, `order-detail`, `my-orders` with their own mutations (single use, so Steiger accepts them); the placeholder `pages/storefront` is removed. `ApiError` now keeps the whole problem body, so the web can read the fresh `quote` of a 409. Country and currency labels moved from `pages/account` to `shared/config`. One new `shared/lib/local-store.ts`. No new npm dependency.
Alternative: features for `add-to-cart` and `place-order`.
Why: Steiger's `insignificant-slice` rule fails CI for a feature used by one page (spec 3 D-14).
By: develop

### D-16 Order list is capped at 50, no paging (replaced by D-22: it pages)
Chosen: `GET /api/orders` returns the latest 50 with `hasMore`; the page says so when there are more.
Alternative: cursor paging.
Why: the logical guide asks that every list be bounded; paging UI is not in the criteria and the spec lists pagination (of products) as a non goal.
By: develop

### D-17 The product list route sits in `CatalogHttpModule`
Chosen: `CatalogModule` stays a plain data module (service, repository). The `GET /api/products` controller and the listing service live in `CatalogHttpModule`, exported from the catalog index and loaded only by `ApiModule`.
Alternative: put the controller in `CatalogModule`.
Why: the existing transactions test loads `CatalogModule` without Redis, and the controller needs the auth guard (which needs Redis through security). Splitting keeps that test unchanged, the same way `jobs/` submodules are split.
By: develop

### D-18 VAT rates have at most two decimals
Chosen: the `vatRates` setting accepts a rate only when it has at most two decimals (`12.5`, `12.35` yes, `12.345` no). The order column `vat_rate_percent` is `numeric(5,2)` and `vatOf` works in hundredths, so the setting, the arithmetic and the stored snapshot now agree.
Alternative: widen the column to more decimals.
Why: a stored rate that differs from the rate the VAT was computed with would break the snapshot rule for receipts and refunds; two decimals is more than any real VAT rate needs.
By: develop (r1 review)

### D-19 Order placement is idempotent
Chosen: `POST /api/orders` needs an `Idempotency-Key` header (400 `IDEMPOTENCY_KEY_REQUIRED` without one), through the same `IdempotencyService.execute` as pay: the key is claimed and committed first, a duplicate in flight is 409, the same key with another body is 422, an unfinished claim runs again once its 60 s lease is over, keys live 24 hours, and a refused placement frees the key. Scope is endpoint `orders.place` and the customer ID, so the same key from two customers is two placements. The stored response holds the order only, never the private token (the token is stored only as a hash): a replay returns the same order with `Idempotent-Replayed: true` and a new private token, replacing the hash on the order (the answer that carried the first token was lost). The expiry job is scheduled only for a first run. The web checkout sends a random key per attempt and keeps it only after `NETWORK_ERROR` and while the cart request is unchanged.
Alternative: An optional header; storing the token in the response body; a deterministic token derived from the order ID.
Why: A lost answer after the server committed must not let the natural retry create a second order, reserve stock twice and hold a second redemption. Required, like pay and refund, so no client can forget it. A token in clear in `idempotency_keys` for 24 hours would break the rule that it is stored only as a hash. The guest lookup, rate limit and quote check still run before the claim, so a retry costs one `checkout-place-ip` token.
By: develop (whole app review fix)

### D-20 A guest cannot tell "not assigned" from "unknown" for a coupon code
Chosen: When the shopper has no session (a guest who named a customer's email), `COUPON_NOT_ASSIGNED` is answered as `COUPON_UNKNOWN` on quote and order, with the same message; a logged in customer still sees the real reason. This amends D-8, which accepted the leak.
Alternative: Refusing every coupon for guests (a coupon would need a session).
Why: Brief 7 and the checkout flow (email first, then coupon) keep working for guests, and a stranger who knows an email can no longer test which codes that customer holds by the answer. Residual: for a code the customer does hold, the specific reasons (expired, used up, no matching lines) are still shown to a guest. A coupon needs the customer's email either way, so the guest can still apply a valid one.
By: develop (whole app review fix)

### D-21 The coupon row is locked only when the coupon has a redemption limit
Chosen: `CouponsService.use` reads the coupon without a lock and takes `FOR UPDATE` (a second read) only when `maxRedemptions` is set. A coupon with no limit has no count to protect, so checkouts that use the same code no longer queue on one row. The lock order is unchanged (products, coupon, customer).
Alternative: A guarded `UPDATE coupons SET redeemed = redeemed + 1 WHERE redeemed < max` counter.
Why: Smallest change that removes the serialisation of the common case (a promotion code for everyone) and keeps the tested behaviour for limited coupons. A coupon's limit never changes after it is created, so the unlocked first read cannot mislead the second.
By: develop (whole app review fix)

### D-22 The customer lists page by `page`; this replaces D-16
Chosen: `GET /api/orders`, `/api/payments` and `/api/refunds` take `page` (default 1, 1 to 1000), 50 rows per page, newest first, with `hasMore` as before; the web pages show "Show older" and "Show newer" buttons. No `page` is the first page, so existing callers are unaffected.
Alternative: A cursor on `created_at, id`; an infinite list that appends pages.
Why: A long lived account can reach every order (brief 7.5). Offset paging reuses the shape of the admin lists and needs no new contract beyond one query schema.
By: develop (whole app review fix)

## ASSUMED (chosen in place of asking; each can be reversed)

- The "private order token" is stored as a column of `orders`, not a separate table (D-2).
- A refused coupon refuses the whole request, with no silent drop or fallback (D-5).
- Guest quote and guest order share the email probing budget with the lookup when the email is unknown (D-8).
- Anyone who knows a customer's email can place an order for that customer; the order is only reachable through its private link or by that customer's login (spec decision, kept).
- Coupon `expired` became `expires_at` (D-3).
- Order references on screen are the first 8 characters of the order ID, uppercase.
- Payment buttons are not shown on the order page (spec 5); it says payment opens in the next update.
