# Orders module

`modules/orders/`. The largest module. Tables: `orders`, `order_lines`. Read the file for the part you touch:

| File | Covers |
| --- | --- |
| [placement-and-pricing.md](placement-and-pricing.md) | Checkout lookup, quote, placing an order, pricing, snapshots, guest tokens |
| [lifecycle-and-expiry.md](lifecycle-and-expiry.md) | Status changes (paid, expired, refunded), the expiry job and sweeper, admin expire |
| [reads-and-lists.md](reads-and-lists.md) | Who may read an order, my orders, admin lists and search, timeline, reorder |

## Routes

| Route | Controller | Does |
| --- | --- | --- |
| `POST /api/checkout/customer` | `orders.controller.ts` | Look up the customer by email at checkout (unknown email refused, brief requirement) |
| `POST /api/orders/quote` | same | Price a cart without saving |
| `POST /api/orders` | same | Place an order (`Idempotency-Key`) |
| `GET /api/orders` | same | My orders, cursor paged, optional `search` |
| `GET /api/orders/:id` | same | One order (customer, or guest with `X-Order-Token`) |
| `GET /api/orders/:id/timeline` | same | Events from audit rows |
| `POST /api/orders/:id/reorder` | same | A cart plan from an old order |
| `POST /api/orders/:id/pay` | payments module | See [../payments/](../payments/) |
| `POST/GET /api/orders/:id/refund` | refunds module | See [../refunds/](../refunds/) |

## Sub folders

| Folder | Holds |
| --- | --- |
| `domain/` | `pricing.ts`, `quote.ts`, `expiry.ts`, `checkout-limits.ts`, `line-quantity.ts`, `reorder.ts`, `timeline.ts`, `fingerprint.ts` |
| `placement/` | `OrderPricingService`, `OrderPlacementService` (the transaction), `ShopperService`, `order-records.ts` |
| `lifecycle/` | `OrderLifecycleService` (every status change), `OrderExpiryScheduler` |
| `jobs/` | `order-expiry.processor.ts`, `expiry-sweeper.processor.ts` |
| `access/` | `OrderAccessService` (internal, not exported) |
| `listing/` | `OrderListingRepository`, `OrdersAdminService` |
| `account/` | `CustomerOrdersService` (overview, deletion locks, `assertOwnedBy` for tickets) |
| `reorder/`, `timeline/` | Reorder plan, timeline |

## Order states

```
pending ──pay──► paid ──refund completed──► refunded
   │
   └──deadline / admin expire──► expired
```

## Invariants

- Amounts are integer minor units, computed only in `domain/pricing.ts`, stored as snapshots and never recalculated.
- One successful payment per order (unique index in payments).
- Stock reserved at placement, returned exactly once (expiry or refund).
- Every status change goes through `OrderLifecycleService` with a guarded update.
- Other modules never read `orders` directly; payments gets the narrow `findPayTarget` (`{ id, customerId }`), refunds and tickets get purpose built methods.
