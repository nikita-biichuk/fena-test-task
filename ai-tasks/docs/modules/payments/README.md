# Payments module

`modules/payments/`. Paying an order through a provider. Table: `payment_attempts`.

## Routes

| Route | Does |
| --- | --- |
| `POST /api/orders/:id/pay` | Pay with `{ simulate: 'success' | 'failure' }` and an `Idempotency-Key` (customer or guest with token) |
| `GET /api/payments` | My payments, cursor paged |
| `GET /api/admin/transactions` | Admin list (via `PaymentsAdminService`) |

## The provider seam (`provider/`)

- `PaymentProvider` (abstract class): `charge(request)` and `refund(request)`.
- `MockPaymentProvider`: answers immediately; outcome from the `simulate` field; failure reasons rotate by attempt number (`PAYMENT_FAILURE_REASONS`, `REFUND_FAILURE_REASONS` in shared).
- `PaymentProviderModule` is worker friendly, so refund processing in the worker uses the same seam.
- A real provider replaces the mock without touching order or refund code.

## Pay, step by step (`payments.service.ts`)

1. Access check through orders (`findPayTarget`, 404 if not yours or a wrong guest token).
2. Suspended customer: 403 before the idempotency claim.
3. `IdempotencyService.execute` claims the key (committed first). Inside the work:
4. Rate limit, 10 per order a minute (`domain/pay-limit.ts`), charged inside the idempotent work so a replay costs nothing.
5. One transaction:
   - `OrderLifecycleService.lockForPayment` (`FOR UPDATE`, held through the provider call);
   - a pending order past `expires_at` (database clock) is expired right here (`trigger: payment`) and answers 409 `ORDER_EXPIRED`;
   - a non pending order is 409;
   - `PaymentProvider.charge`;
   - `handleResult`, the one path for every provider result: insert a `payment_attempts` row; on success `markPaid`, coupon `consumeForOrder`, `completed_orders_count` + 1, audit `order.paid`, and the `order_confirmation` outbox row; on failure the attempt row and audit only (the order stays payable).

A partial unique index allows one `succeeded` attempt per order.

## Confirmation email

Variables built in `domain/confirmation-email.ts` (`confirmationEmailVariables`): formatted amounts (`formatMoney`, currency sign included), `vatRatePercent`, `deliveryCountry`, `orderUrl` (web origin + `/orders/:id`, no token). Sent to the order's email snapshot.

`ConfirmationResendService` (admin "resend confirmation"): locks the order (`lockForConfirmation`), refuses an order that is not paid or refunded (409 `ORDER_NOT_PAID`) or whose recipient was deleted (409 `EMAIL_RECIPIENT_DELETED`), audits `order.confirmation_resent`.

## Known limitation

Holding the order lock through the provider call is fine for the instant mock. A real provider needs an "in progress" payment state and a webhook to confirm, instead of a lock held across a network call.

## Tests

`test/integration/payments.int.test.ts`, `order-lifecycle.int.test.ts`.
