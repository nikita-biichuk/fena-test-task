# 0004. Catalog, cart and order creation

**Date**: 2026-12-04
**Status**: In Progress

## Summary

This is the core of the brief: browse products, fill a cart, check out with an email, apply a coupon, see an exact price breakdown, and place an order that reserves stock. A guest gets a private link to their order; a logged in customer also sees it under "My orders". Paying and expiry come in spec 5, so an order created here simply waits as `pending`.

## Outcome

Anyone can browse products in GBP or EUR, build a cart, enter the email of an existing customer, apply one coupon and place an order. The customer sees every line, the discount, VAT and the total before and after placing it. Stock and coupons can never be oversold by two customers checking out at the same time.

## Acceptance criteria

- **AC-1**: the products page lists every product with name, short description, a category icon, a stock badge and its unit price including VAT, rounded half up to the minor unit. A product with no price in the shown currency is marked unavailable and cannot be added. A product out of stock without `allowSellingWhenOutOfStock` cannot be added. (`verify`)
- **AC-2**: a guest picks GB/£ or IE/€ in the header (default GB), and the choice survives a reload. Prices shown use that currency and that country's VAT rate from settings. A logged in customer always sees their own `orderCurrency` and `deliveryCountry`, and the picker is not offered. (`verify`)
- **AC-3**: the cart lives in the browser: add, change quantity (1 to the `maxQuantityPerLine` setting), remove, and it survives a reload. The header shows the item count. (`verify`)
- **AC-4**: at checkout a guest enters an email first. An unknown email returns 404 with "No account found for this email. Use the email registered with your account." A logged in customer skips this step. A found email returns only that customer's `orderCurrency` and `deliveryCountry`, never their name, ID or coupons. Email lookups are limited to 10 per IP per minute. (`test`)
- **AC-5**: the quote shows each line's net, VAT and total, and the order's subtotal, discount, net, VAT and total, in the customer's own currency and their delivery country's VAT rate. Amounts are integer minor units, the discount applies before VAT, and each line is rounded half up before summing. The line total is authoritative, so it may differ by a penny from the displayed unit price times quantity. If the customer's currency or country differs from what the guest was shown, the UI says so and shows the re-quoted prices. (`test`)
- **AC-6**: one coupon per order. A coupon is rejected with a specific reason when it is unknown, expired, not assigned to this customer, matches no line in the cart (category coupon), or has no redemptions left. (`test`)
- **AC-7**: placing an order creates it as `pending` with `expires_at` set from the `orderExpiryMinutes` setting at that moment. The order stores its VAT rate and totals, and each line stores the product name, unit price, quantity, discount, net, VAT and total. The order also stores the customer email it was placed with. Stock is reserved by decrementing each product's `inStock`, and the coupon redemption is `reserved`, in the same transaction. Prices sent by the client are ignored. (`test`)
- **AC-8**: each quote carries a fingerprint (a hash of the lines, quantities, unit prices, VAT rate, coupon, discount and total). Placing an order sends back the fingerprint the customer confirmed. If the server's fresh quote has a different fingerprint, the order is not created and the API returns 409 with the fresh quote, so a customer never commits to a price they did not see. (`test`)
- **AC-9**: two parallel orders for the last unit of a product: exactly one succeeds and the other gets 409 naming the product. With `allowSellingWhenOutOfStock` both succeed and stock goes negative. Two parallel orders using the last redemption of a coupon: exactly one gets the discount. (`test`)
- **AC-10**: an order with a product that has no price in the customer's currency is rejected with 422 naming the product. (`test`)
- **AC-11**: after placing an order the customer lands on its order page. A guest reaches it through a private link that opens only that order; a wrong or missing token returns 404. The owner can open it with their session too. The page shows lines, discount, VAT, total, status and a countdown to `expires_at` based on server time. (`test`)
- **AC-12**: a logged in customer sees "My orders", newest first, with status badges, and can open each one. Another customer's order returns 404. (`test`)
- **AC-13**: unit tests cover pricing in GBP and EUR, GB 20% and IE 23% VAT, discount before VAT, half up rounding, and a category coupon applied only to matching lines. (`test`)
- **AC-14**: products, cart, checkout and order pages have no horizontal scroll at 375px, and every form control has a label and works by keyboard. (`verify`)

## Constraints

- UI uses theme tokens only (`bg-primary`, `text-muted-foreground`, `border-border` and so on). No literal colors in classes or styles (`text-[#4535]`, `bg-[rgb(...)]`) and no raw palette classes (`bg-blue-500`), so the palette changes in one place.
- Prices, discounts and VAT are computed only on the server, in the domain layer, as integers. Stored order and line amounts are never recalculated.
- Stock reservation and coupon redemption happen in the order's transaction with row locks, and product rows are always locked in ascending product ID order so two carts cannot deadlock.
- The private order token is random and stored only as a hash. It grants read and pay on that one order, nothing else.
- Order and product contracts (schemas, the status enum) are defined in `packages/shared`.
- Customers and products are read through their modules' services, never their tables.

## Non goals

- Payment, expiry, reorder and emails (spec 5). Refunds (spec 6).
- Product detail pages, search, pagination, images.
- Shipping costs and address entry: the delivery country comes from the customer record.
- Server side carts.

## Decisions

- **UI pages are designed with the `ui-ux-pro-max` and `frontend-design` skills on the current shadcn theme**: polished, consistent pages without a separate design phase; the brief says visual design is not a priority, so no design files.
- **Cart in browser storage**: works for guests, survives reloads, and the server reprices everything anyway.
- **Private order link for guests**: matches the brief's email first checkout with no login wall, without letting anyone who knows an email read that customer's orders.
- **Prices shown including VAT**: shop customers in the UK and Ireland expect it. The source is the guest's picked country or the customer's `deliveryCountry`, and the rate comes from the `vatRates` setting.
- **Order payment status is `pending | paid | expired`**, defined in `packages/shared`: spec 6 adds `refunded`. The brief names `expired` explicitly. The brief's "order status" and "payment status" are one field here, a documented assumption.
- **Reservation decrements `inStock`** and expiry or refund adds it back: one number that the storefront badge, admin edits (spec 7) and every release path agree on.
- **Anyone who knows a customer's email can place an order for that customer**, because the brief requires email only checkout. It is a documented assumption, softened by the lookup rate limit and audit rows; the order only becomes visible to that customer, never to the person who placed it beyond its private link.
- **The client sends back the quote fingerprint it confirmed, and the server rejects a mismatch with a fresh quote**: protects customers from price or setting changes between quote and order; a bare total is too weak, since a changed price plus a dropped coupon can produce the same total.
- **Coupons move into their own tables (`coupons`, `customer_coupons`, `coupon_redemptions`)**: as in `docs/initial-decisions.md`; the seed converts the brief's per customer coupons.

## Left to the builder

Endpoint paths and payloads (within `/api` and shared contracts), how the private token travels in the URL, table shapes, page layouts in the current shadcn style, the category icons, and how the countdown stays in sync with server time.

## Context

The brief's orders module is the heart of the assessment: email first checkout that rejects unknown customers, eligible coupons, UK and Ireland VAT, and a full price breakdown. Several customers may check out at once on several API instances, so stock and coupons must be safe under concurrency.

## Rationale

Computing everything server side and storing snapshots keeps receipts and refunds identical to what was charged, at the cost of some duplicated data on each line. Row locks are simple and correct at this scale; the runner up, optimistic stock counters, needs retries. The private link adds a token table but avoids a login wall the brief does not ask for. Showing prices with VAT means the guest view can change when the real customer's country differs, which AC-5 covers with a notice.
