# Concurrency and correctness

Many API and worker instances run at once. These are the tools used to keep money, stock and states correct, and the rules for using them.

## Transactions

- `TransactionRunner.run(fn)` (`infrastructure/database/transaction/`) opens one transaction; every repository reads `DatabaseService.db`, which is the open transaction, so one transaction spans modules.
- Audit rows and outbox rows are written inside the same transaction as the change they describe.
- Read settings before opening a transaction (a settings reload needs its own pool connection).
- `IdempotencyService.execute` must be called outside a transaction (it throws inside one).

## Row locks

| Lock | Meaning | Used for |
| --- | --- | --- |
| `FOR UPDATE` | Exclusive; others wait | Products at placement, the order at pay/expire/refund, the refund row, tickets on anonymisation |
| `FOR NO KEY UPDATE` | Exclusive but does not block `FOR KEY SHARE` | Account deletion locking every order of the customer |
| `FOR KEY SHARE` | Row must not be deleted or re-keyed meanwhile | The customer row at placement, login (`lockForLogin`), ticket send |
| `FOR UPDATE SKIP LOCKED` | Take only rows nobody holds | Purge and sweep batches |
| `pg_advisory_xact_lock` | Lock on a value, not a row | Ticket confirmation cap per email address |

## Required lock orders

Deadlocks are prevented by a fixed order. New code touching the same rows must follow it.

| Flow | Order |
| --- | --- |
| Place an order | products in ascending ID (`CatalogService.lockForOrder`), then the coupon (only if it has `maxRedemptions`), then the customer `FOR KEY SHARE` last |
| Any flow on an existing order | the order row, then products ascending, then the redemption, then the customer |
| Account deletion | every order of the customer ascending (`FOR NO KEY UPDATE`), then the customer, then their tickets |
| Login session open | the login token row, then the customer `FOR KEY SHARE` |
| Ticket send (customer) | the customer `FOR KEY SHARE` first inside the idempotent work |

## Guarded updates

Every status change names the states it may start from:

```sql
UPDATE orders SET status = 'expired' WHERE id = $1 AND status = 'pending' AND expires_at <= now();
```

Zero rows changed means another actor won: answer 409 or stop quietly (a job). Used for orders (pay, expire, refund), refunds (`allowedSources` in `refunds/domain/refund-state.ts`), tickets, customer suspension, coupons.

## Database constraints as the last guard

- `payment_attempts`: partial unique index, one `succeeded` attempt per order.
- `refunds`: partial unique index, one refund per order that is not `rejected`.
- `products`: unique index on `lower(name)`.
- `customers`: check keeps `status`, `suspended_at` and `suspension_reason` in step.
- `audit_logs`: append only trigger (one narrow redaction exception, see [../modules/audit/](../modules/audit/)).

## Idempotency keys

`infrastructure/idempotency/idempotency.service.ts`, table `idempotency_keys`.

- Required on: `POST /orders` (`orders.place`), pay, customer refund request (`orders.refund`), admin order actions (`admin.orders.<action>`), ticket creation (`tickets.create`).
- Flow: claim the key (committed first) → run the work → store the answer for 24 hours.
- Same key, same body, finished: the stored answer is replayed.
- Same key in flight: 409 `REQUEST_IN_PROGRESS`. A claim older than its 60 s lease runs again only with the same body.
- Same key, different body: 422.
- An error frees the key.
- Scope per endpoint and resource: customer ID, order ID, or for a guest ticket `guest:<sha256(email, IP)>`.
- The web client keeps the key on a lost answer or a 409 in progress and makes a new one for a new action (`apps/web/src/shared/lib/use-idempotency-key.ts`).

## Clock

Deadlines use the database clock: `expires_at` is `clock_timestamp()` plus the setting at insert; "is it due" checks compare with `now()` in SQL. Never compare deadlines with the Node clock.

## Checklist for a new write

- [ ] One transaction; audit and outbox rows inside it.
- [ ] Locks follow the table above.
- [ ] Status changes are guarded updates.
- [ ] Repeatable by a retry? Needs an `Idempotency-Key`.
- [ ] A job it schedules is added after commit and is idempotent.
- [ ] An integration test with two connections if a race is plausible.
