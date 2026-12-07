# packages/shared

## Overview

Code that the backend and the web app both use, grouped by domain folder under `src/` (`common/`: money, market (countries, currencies, price list), paging (the `cursor` and `limit` members, and `searchText`, the trimmed search box value every list with a search takes, the customer's own orders list included), ids (`isUuid`, and `idFilter`, the optional ID filter of an admin list), problem, queues, idempotency (the header, key pattern and error codes), `time-zone` (`timeZoneSchema`, `isKnownTimeZone`, `DEFAULT_TIME_ZONE`: the zone the admin day filters read their days in), and it imports no other domain folder; `auth/`, `catalog/` (catalog, products, customers), `account/` (the logged in customer's profile, self edit, self deletion and Overview contracts), `orders/`, `payments/`, `refunds/`, `tickets/`, `email/`, `audit/`, `settings/`, `admin/`), behind one entry point: zod 4 schemas and their inferred types: problem details and error codes, audit categories and typed actions, settings with their bounds (`supportEmail` is a trimmed email, and `publicConfigSchema` names the only settings a visitor may read, answered by `GET /api/config`), email types with their variables and default templates, queue names, customers and products (`catalog/product-icon.ts`: the curated icon key list and its write only zod enum; a product, a shop item and an order line carry the icon as plain nullable text), and the auth contracts (login link request, session user, `isSafeRedirectPath`), the catalog list, quote and order contracts (`catalog/catalog.ts`, `orders/order.ts`: payment status enum, error codes, fingerprint carrying quote, private token header), the payment, timeline and reorder contracts (`payments/payment.ts`: attempt outcomes and failure reasons, pay request and answer, My payments, the strict timeline entry, the reorder plan), the refund contracts (`refunds/refund.ts`: statuses, the customer facing statuses, simulated outcomes and failure reasons, error codes, request, answer and admin queue schemas), the support ticket contracts (`tickets/ticket.ts`: statuses, limits, `ticketReference`, error codes, the create body and answer, the admin list, detail and open count), the list contract (`common/paging.ts`: `cursorQueryShape` (`cursor`, `limit` 1 to 100, default 20), `pagingQueryShape` (adds `dir`), `listPageSchema(item)` and `ListPage<T>` = `{ items, nextCursor, prevCursor }`, no page numbers or totals; the cursor itself is opaque and made by the server) and the admin contracts ( `admin/admin.ts`: dashboard, orders, transactions, failed emails, audit list; `admin/admin-shop.ts`: customers, products, coupons; settings bounds and meta in `settings/settings.ts`; template preview and sample data in `email/email.ts`), the customer list query (`customerListQuerySchema` in `orders/order.ts`: `cursor` and `limit`), and the money helpers (`common/money.ts`: integer `mulDivHalfUp`, `vatOf`, `addVat`, `priceIn`, `formatMoney`). The web app only formats money; it never computes prices. One entry point, `src/index.ts`, consumed as TypeScript source.

## Commands

```bash
pnpm --filter @fena-test-task/shared test
pnpm --filter @fena-test-task/shared typecheck
```

## Conventions

- Define each contract once as a zod schema and export its type with `z.infer`. Neither side redefines it.
- Adding an audit action, a queue, an email type, a setting or a standard error code (`ERROR_CODES`) happens here first (the area file's one line JSDoc on the symbol; `src/index.ts` re-exports the whole file). A more specific code set per error with `DomainErrorOptions.code` is not listed here, except the code sets a module's errors file is typed against (`ORDER_ERROR_CODES` and `COUPON_ERROR_CODES` in `orders/order.ts`, `PAYMENT_ERROR_CODES`, `IDEMPOTENCY_ERROR_CODES` (`common/idempotency.ts`), `REFUND_ERROR_CODES`, `TICKET_ERROR_CODES`, `LOGIN_LINK_ERROR_CODES`, `CUSTOMER_STATE_ERROR_CODES`, `ACCOUNT_ERROR_CODES` and `EMAIL_ERROR_CODES` (`email/email.ts`)).
- What `src/index.ts` exports: `export * from` each area file, so every export of an area file is public. Export from an area file every zod schema and its inferred type (the contract, even before a consumer needs it), every constant, enum list and label set a contract defines, and the helpers that more than one consumer calls; a helper only its own file uses stays unexported (the one exception, `extractTemplateVariables`, is public because its placeholder rule is unit tested directly), and there is no placeholder export. Every export has a one line JSDoc where it is defined.
- Pure TypeScript only: no Node APIs (its tsconfig has no Node types, so typecheck fails), no NestJS, no React.
- Imports nothing from `apps/` or `packages/server-core` (lint enforced).
- Consumers import only `@fena-test-task/shared`, never a subpath. The domain folders are internal: `src/index.ts` stays the single public entry, so moving a file between folders never changes a consumer.

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`
- `ai-tasks/_root/0002-infrastructure/spec.md`
- `ai-tasks/_root/0003-auth/spec.md`
- `ai-tasks/_root/0004-catalog-and-ordering/spec.md`
- `ai-tasks/_root/0005-payments-and-lifecycle/spec.md`
- `ai-tasks/_root/0006-refunds/spec.md`
- `ai-tasks/_root/0007-admin-panel/spec.md`
- `ai-tasks/_root/0008-polish/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
