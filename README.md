# Fena test task

An e-commerce Orders module built for the Fena full-stack assessment. Customers browse products, build a cart and check out with VAT and discount coupons. They pay through a simulated provider and get a confirmation email. An unpaid order expires on its own after 10 minutes, and a paid order can be fully refunded. An admin panel manages orders, refunds, customers, products and settings.

**Built as a working demo.** I treated the brief as a real shop, so every flow can be clicked through end to end: order, payment, the email in Mailpit, expiry, refund, and the admin side. That is why the app has more than the brief asks: an admin panel (refunds, failed emails, products, customers, coupons, audit log), account suspension and deletion, reordering and one way support tickets. The brief's flows came first and have the most tests.

It is built with NestJS (an API and a background worker), React, PostgreSQL, and Redis with BullMQ.

## Screenshots

### Shop

**Storefront**

![Storefront](docs/screenshots/storefront.png)

**Checkout with a coupon**

![Checkout with a coupon](docs/screenshots/checkout.png)

**Order awaiting payment, with the 10 minute countdown**

![Order awaiting payment, with the 10 minute countdown](docs/screenshots/order-awaiting-payment.png)

**Paid order**

![Paid order](docs/screenshots/order-paid.png)

**Magic link login**

![Magic link login](docs/screenshots/login.png)

**My orders**

![My orders](docs/screenshots/account-orders.png)

### Admin panel

**Dashboard**

![Dashboard](docs/screenshots/admin-dashboard.png)

**Refunds queue**

![Refunds queue](docs/screenshots/admin-refunds.png)

**Orders**

![Orders](docs/screenshots/admin-orders.png)

**Audit log, dark theme**

![Audit log, dark theme](docs/screenshots/admin-audit-dark.png)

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
