# Coupons module

`modules/coupons/`. Tables: `coupons` (the definition), `customer_coupons` (which customer holds which coupon), `coupon_redemptions` (one per use on an order).

## Rules (`domain/coupon-rules.ts`)

Codes are normalised (`trim().toUpperCase()`). `couponRefusal` checks in this order; the order matters (a customer who does not hold a coupon learns nothing else about it):

1. Unknown code: `COUPON_UNKNOWN`.
2. Not assigned to this customer: `COUPON_NOT_ASSIGNED` (a guest gets `COUPON_UNKNOWN` instead).
3. Expired: `COUPON_EXPIRED`.
4. A category coupon with no line in its category (or a plain coupon with no lines): `COUPON_NO_MATCHING_LINES`.
5. `max_redemptions` reached by active redemptions: `COUPON_EXHAUSTED`.

One coupon per order. A category coupon discounts only the lines in its category. The discount is applied before VAT (pricing is in orders).

## Redemption states

| State | When |
| --- | --- |
| `held` | Order placed, waiting for payment |
| `consumed` | Order paid (stays consumed after a refund) |
| `released` | Order expired; the use is given back |

Active redemptions (held or consumed) count toward `max_redemptions`.

## Services

| Service | Does |
| --- | --- |
| `CouponsService.use` | Validate and hold at placement; with `lock: true` locks the coupon row (only when it has `max_redemptions`), after the products |
| `CouponsService.consumeForOrder`, `releaseForOrder` | Called by payment and expiry |
| `CouponsService.removeAssignmentsOf` | Account deletion |
| `CouponsAdminService` | `createByAdmin`, `expireByAdmin`, `assignByAdmin`, audited |

`orders.coupon_id` is a plain ID snapshot written at placement, so the orders module never reads the redemptions table (admin "orders with this coupon" filter).

## Seed

`WELCOME10` and `OLD25` (see `docs/getting-started.md`); the coupon seed takes customer IDs from `findCustomerIdsByEmail`, so customers are seeded first.
