# packages/shared

## Overview

Code that the backend and the web app both use: zod 4 schemas and their inferred types: problem details and error codes, audit categories and typed actions, settings with their bounds, email types with their variables and default templates, queue names, customers and products, and the auth contracts (login link request, session user, `isSafeRedirectPath`), the catalog list, quote and order contracts (`catalog.ts`, `order.ts`: payment status enum, error codes, fingerprint carrying quote, private token header), the payment, timeline and reorder contracts (`payment.ts`: attempt outcomes and failure reasons, the idempotency header, pay request and answer, My payments, the strict timeline entry, the reorder plan), the refund contracts (`refund.ts`: statuses, the customer facing statuses, simulated outcomes and failure reasons, error codes, request, answer and admin queue schemas), the admin contracts (`paging.ts`: the page and sort shapes every admin list shares, `pageOf`; `admin.ts`: dashboard, orders, transactions, failed emails, audit list; `admin-shop.ts`: customers, products, coupons; settings bounds and meta in `settings.ts`; template preview and sample data in `email.ts`), the customer list `page` query (`customerListQuerySchema` in `order.ts`), and the money helpers (`money.ts`: integer `mulDivHalfUp`, `vatOf`, `addVat`, `priceIn`, `formatMoney`). The web app only formats money; it never computes prices. One entry point, `src/index.ts`, consumed as TypeScript source.

## Commands

```bash
pnpm --filter @fena-test-task/shared test
pnpm --filter @fena-test-task/shared typecheck
```

## Conventions

- Define each contract once as a zod schema and export its type with `z.infer`. Neither side redefines it.
- Adding an audit action, a queue, an email type, a setting or a standard error code (`ERROR_CODES`) happens here first (one export per symbol in `src/index.ts`, each with a one line JSDoc). A more specific code set per error with `DomainErrorOptions.code` is not listed here, except the code sets a module's errors file is typed against (`ORDER_ERROR_CODES` and `COUPON_ERROR_CODES` in `order.ts`, `PAYMENT_ERROR_CODES`, `REFUND_ERROR_CODES`, `LOGIN_LINK_ERROR_CODES`).
- What `src/index.ts` exports: every zod schema and its inferred type (the contract, even before a consumer needs it), every constant, enum list and label set a contract defines, and the helpers that more than one consumer calls. A helper only its own file uses stays unexported (`extractTemplateVariables` in `email.ts`), and there is no placeholder export.
- Pure TypeScript only: no Node APIs (its tsconfig has no Node types, so typecheck fails), no NestJS, no React.
- Imports nothing from `apps/` or `packages/server-core` (lint enforced).
- Consumers import only `@fena-test-task/shared`, never a subpath.

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`
- `ai-tasks/_root/0002-infrastructure/spec.md`
- `ai-tasks/_root/0003-auth/spec.md`
- `ai-tasks/_root/0004-catalog-and-ordering/spec.md`
- `ai-tasks/_root/0005-payments-and-lifecycle/spec.md`
- `ai-tasks/_root/0006-refunds/spec.md`
- `ai-tasks/_root/0007-admin-panel/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
