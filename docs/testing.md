# Testing

Tests run against real Postgres, Redis and Mailpit (Testcontainers), not mocks. Docker is the only requirement.

| Type | Covers |
| --- | --- |
| Unit | Pricing, VAT, rounding, coupon rules, refund state machine |
| Integration | Every API route, worker jobs, races, the email pipeline, access rules |
| Web | Main pages and flows |
| End to end | Five browser journeys: shopper, account and refund, admin, support ticket, expiry |

## Most important scenarios

- Prices, discounts and VAT are correct for both GBP and EUR.
- Parallel orders for the last item in stock: only the available quantity sells.
- A payment and an expiry at the same moment: exactly one wins.
- The same idempotency key sent twice: one order or one payment.
- An order expires on its own, with no browser open, and the sweeper catches lost jobs.
- When email fails, the order stays paid and the email retries until it is sent.
- A customer cannot see or refund another customer's order.
- A support ticket sent twice with one key is saved once, a guest cannot replay another's key, and the confirmation email never repeats the sender's text and stops after 3 an hour per address.
- Deleting an account, or 90 days after a ticket is closed, removes the ticket's email and text.

Run `pnpm test` and `pnpm e2e`. CI runs both.
