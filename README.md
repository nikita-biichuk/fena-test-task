# Fena test task

An e-commerce Orders module built for the Fena full-stack assessment. Customers browse products, build a cart and check out with VAT and discount coupons. They pay through a simulated provider and get a confirmation email. An unpaid order expires on its own after 10 minutes, and a paid order can be fully refunded. An admin panel manages orders, refunds, customers, products and settings.

**Built as a working demo.** I treated the brief as a real shop, not a set of endpoints. You can click through every flow end to end: a customer orders and pays, the email lands in Mailpit, the order expires or gets refunded, and an admin sees and acts on all of it. That is why the app has more than the brief asks: an admin panel to approve refunds and retry failed emails, product, customer and coupon management, account suspension and deletion, an audit log, reordering and support tickets, one way (a Contact support button, answered by email). The brief's flows came first and have the most tests. The admin panel and account management came last, in their own specs, separate from the core.

It is built with NestJS (an API and a background worker), React, PostgreSQL, and Redis with BullMQ.

## Docs

- [Overview](docs/overview.md): what the app does, the stack, key decisions, assumptions and limitations
- [Getting started](docs/getting-started.md): how to set up, run and try the app
- [Architecture](docs/architecture.md): components, how they connect, production readiness
- [Data model](docs/data-model.md): every table, its fields and relations
- [Testing](docs/testing.md): test approach and the most important scenarios
- [How I used AI](docs/ai-workflow.md): my AI-assisted development workflow

## Quick start

Requires Node 24, pnpm 10 and Docker.

```bash
pnpm install && pnpm bootstrap && pnpm dev
```

Then open http://localhost:3000. The full guide, with the seed accounts, is in [Getting started](docs/getting-started.md).
