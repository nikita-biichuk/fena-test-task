# Refunds module

`modules/refunds/`. Full refunds of paid orders with admin approval. Table: `refunds`. Processing details: [processing.md](processing.md).

## Nest modules

| Module | Loaded by | Holds |
| --- | --- | --- |
| `RefundsModule` | API | Customer routes, `RefundsService`, `RefundOpeningService`, `RefundDecisionsService` |
| `RefundsCoreModule` | API and worker | Repository, `RefundJobScheduler`, `RefundProcessingService` (no HTTP) |
| `RefundsJobsModule` | worker | The `refunds` job and the `refund-sweeper` |

## Routes

| Route | Who | Does |
| --- | --- | --- |
| `POST /api/orders/:id/refund` | customer | Request a refund (`Idempotency-Key`, scope `orders.refund`) |
| `GET /api/orders/:id/refund` | customer | The order's refund |
| `GET /api/refunds` | customer | My refunds, cursor paged |
| `/api/admin/refunds` list, approve, reject, simulate | admin | `modules/admin/refunds/admin-refunds.controller.ts` |
| `POST /api/admin/orders/:id/refund` | admin | Open a refund for the customer (scope `admin.orders.refund`) |

## State machine (`domain/refund-state.ts`)

```
requested ──approve──► approved ──simulate──► processing ──success──► refunded
    │                                            │   ▲
    └──reject──► rejected                        ▼   │ simulate again
                                            refund_failed
```

- Every change is a guarded update naming the statuses it may start from (`allowedSources`).
- A partial unique index allows one refund per order that is not `rejected` (a rejected one may be followed by a new request).
- A customer sees `refund_failed` as `processing` (`customerStatusOf`).

## Opening a refund (`refund-opening.service.ts`)

The one place a refund is opened (customer and admin): lock the order, check it is `paid`, no active refund, inside the window, insert, audit `refund.requested`. The window counts from `orders.paid_at` (database clock) with `refundWindowDays` read at the request (`domain/refund-timing.ts`). The customer is re-read under the order lock; a deleted customer is 404.

## Decisions (`refund-decisions.service.ts`)

- Approve: `requested → approved`, audit `refund.approved` with `changes`.
- Reject: requires a reason, `requested → rejected`, audit `refund.rejected`, queues the `refund_rejected` email.
- Simulate (success or failure): `approved` or `refund_failed` → `processing`, **stores the chosen outcome on the refund row in the same update**, audits `refund.processing`, schedules the job.

Audit rows of refund steps target the order and carry `refundId`; admin steps take an `AuditActor` from `adminActor(principal)`.

## Money

`domain/net-by-currency.ts` (`netByCurrency`): paid minus refunded per currency, never summed across currencies; used by the dashboard and the account overview.
