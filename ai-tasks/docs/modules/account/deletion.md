# Account deletion

`modules/account/account-deletion.service.ts`. Reached by `DELETE /api/account` (the customer) and `DELETE /api/admin/customers/:id` (an admin).

## Why anonymisation, not removal

Personal data must go; orders, payments, refunds and amounts must stay for accounting and the admin's numbers. So personal fields are replaced with placeholders and every copy of personal data elsewhere is scrubbed in the same transaction.

## The transaction, in order

1. Lock every order of the customer in ascending ID order (`CustomerOrdersService.lockAll`, `FOR NO KEY UPDATE`: waits for a payment, expiry or refund, but not for the `FOR KEY SHARE` of an attempt row).
2. Lock the customer row (same order as every flow on an existing order: orders, then customer).
3. Check, only now, so an order placed meanwhile is seen:
   - an order waiting for payment: 409 `CUSTOMER_HAS_PENDING_ORDER`;
   - a refund not `refunded` or `rejected`: 409 `CUSTOMER_HAS_OPEN_REFUND`;
   - already deleted: 409 `CUSTOMER_DELETED`.
4. Rewrite the customer: name `Deleted customer`, email `deleted-<id>@deleted.invalid` (`deletedCustomerEmail` in shared; `.invalid` never receives mail), status `deleted`, suspension reason cleared.
5. Replace `orders.customer_email` on every order.
6. `OutboxService.anonymiseFor`: every outbox row about the customer, their orders or their address gets the placeholder recipient, the `name` variable and secret variables replaced, and stored renderings rewritten. A row not yet sent ends `failed` ("recipient deleted"). `storeRendering` is guarded on `to_email` so a rendering for the old address is refused.
7. Refund rejection reasons removed (`CustomerRefundsService.removeReasonsOf`), with `DELETED_ACCOUNT_TEXT_REMOVED`.
8. Coupon assignments deleted (`CouponsService.removeAssignmentsOf`).
9. Tickets anonymised (`TicketAnonymisationService.anonymiseFor`, after the customer lock; a ticket never blocks deletion).
10. Stored idempotency answers about the customer and their orders forgotten (`IdempotencyService.discardCompleted`).
11. Every session ended.
12. Audit: `customer.deleted` with only `changes.status`; earlier audit rows about the customer lose name, email and suspension reason (`AuditService.redactPersonalData`, see [../audit/](../audit/)).

## What stays

Orders, lines, payments, refunds, redemptions, amounts, counters, the IP and user agent of auth audit rows.

## After deletion

- The account is read only (409 `CUSTOMER_DELETED` on edit, suspend, unsuspend, delete).
- It is unknown by its placeholder email; login treats it as an unknown address.
- An admin retry of an email to the placeholder is 409 `EMAIL_RECIPIENT_DELETED`.

## Adding new personal data anywhere

If a new table or column holds a customer's personal data, add its scrub to this transaction (through the owning module's service) and a case to `test/integration/account-deletion.int.test.ts`.
