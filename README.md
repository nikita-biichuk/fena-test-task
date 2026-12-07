# Fena test task

An e-commerce Orders module built for the Fena full-stack assessment. Customers browse products, build a cart and check out with VAT and discount coupons. They pay through a simulated provider and get a confirmation email. An unpaid order expires on its own after 10 minutes, and a paid order can be fully refunded. An admin panel manages orders, refunds, customers, products and settings.

It is built with NestJS (an API and a background worker), React, PostgreSQL, and Redis with BullMQ.

## Docs

- [Getting started](docs/getting-started.md): how to set up, run and try the app
- [Architecture](docs/architecture.md): components, how they connect, production readiness
- [Data model](docs/data-model.md): every table, its fields and relations
- [Decisions](docs/decisions.md): key decisions, assumptions, known limitations
- [Testing](docs/testing.md): test approach and the most important scenarios
- [How I used AI](docs/ai-workflow.md): my AI-assisted development workflow

## Quick start

Requires Node 24, pnpm 10 and Docker.

```bash
pnpm install && pnpm bootstrap && pnpm dev
```

Then open http://localhost:3000. The full guide, with the seed accounts, is in [Getting started](docs/getting-started.md).
