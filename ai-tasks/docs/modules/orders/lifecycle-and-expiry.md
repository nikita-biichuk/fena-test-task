# Order lifecycle and expiry

`lifecycle/order-lifecycle.service.ts` owns every status change of an order. Other modules call it; nothing else updates `orders.status`.

## Status changes

| Method | Called by | Does |
| --- | --- | --- |
| `lockForPayment` | payments | `FOR UPDATE` on the order, held through the provider call |
| `markPaid` | payments `handleResult` | Guarded update `pending → paid`, `paid_at` |
| `expire` | expiry job, sweeper, pay (overdue) | Guarded update on `pending` past `expires_at` |
| `expireByAdmin` | admin order actions | Locks the order, guarded update on `pending` without the due condition |
| `lockForRefund` | refund processing | `FOR UPDATE` on the order |
| `markRefunded` | refund processing | `paid → refunded`, stock back once |
| `findEmail` | refunds | The email snapshot on the order (where refund emails go) |
| `findPayTarget` | payments | `{ id, customerId }` only |

## Expiry, the full picture

Three paths reach the same guarded update; any of them may run first, all are safe to run twice:

1. **Delayed job** (`jobs/order-expiry.processor.ts`): added after placement commits, delay computed from the database clock. If it wakes before the database says the order is due (`not_due`), it moves itself back to delayed for the remaining time.
2. **Sweeper** (`jobs/expiry-sweeper.processor.ts`, every 60 s): expires every overdue pending order; catches jobs Redis lost. It only expires.
3. **Pay**: a pending order past `expires_at` (database clock) is expired inside the pay transaction with `trigger: payment`, then 409 `ORDER_EXPIRED`.

`expire()` when it wins: status `expired`, stock back (products locked ascending), coupon redemption `released`, `abandoned_orders_count` + 1, audit `order.expired`. No email.

Admin "expire now": the same steps plus an audit row with the admin and `changes.status`.

## Pay versus expiry

Pay holds the order row lock for the whole call. Expiry's guarded update waits for that lock; after pay commits `paid`, the update matches nothing. If expiry took the lock first, pay sees `expired` and refuses. Exactly one wins. Tested in `test/integration/order-lifecycle.int.test.ts`.

## Lock order on an existing order

Order row → products ascending → redemption → customer.

## Why `clock_timestamp()` for `expires_at`

`now()` is the transaction start, which comes before the product and coupon locks; under contention that would shorten the payment window. `clock_timestamp()` is read at the insert, so `expires_at - created_at` is the setting plus a few milliseconds.
