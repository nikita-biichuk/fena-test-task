# Shared package

`packages/shared/src/`. Contracts and small helpers used by both the backend and the web app. Imports no Node, Nest or React.

## Why it exists

A request or response shape is defined once as a zod schema. The API validates with it (`nestjs-zod` DTOs), the web parses responses with it. Renaming a field breaks the build on both sides instead of failing at runtime. Contracts are never redefined in api or web.

## Layout

| Area | File | Holds |
| --- | --- | --- |
| Money | `common/money.ts` | Minor unit helpers, VAT, half up rounding (`mulDivHalfUp`, `vatOf`), `formatMoney` |
| Markets | `common/market.ts` | `COUNTRIES` (GB, IE), currencies |
| Paging | `common/paging.ts` | `cursorQueryShape`, `pagingQueryShape`, `LAST_PAGE_CURSOR`, `searchText`, `SEARCH_MAX_LENGTH`, `ListPage` |
| Errors | `common/problem.ts` | Problem shape and error codes |
| Idempotency | `common/idempotency.ts` | Header name and key format |
| IDs | `common/ids.ts` | UUID checks, `idFilter` |
| Time zones | `common/time-zone.ts` | `timeZoneSchema` (IANA zones with an area, or UTC) |
| Queues | `common/queues.ts` | `QUEUE_NAMES`, `CONSUMER_QUEUES` |
| Orders | `orders/order.ts` | Quote, place, order detail, lists (`customerListQuerySchema`, `customerOrderListQuerySchema`), `orderReference` |
| Payments | `payments/payment.ts` | Pay body (`simulate`), attempts, failure reasons |
| Refunds | `refunds/refund.ts` | Refund states, requests, admin decisions |
| Tickets | `tickets/ticket.ts` | Ticket form, list, detail, `ticketReference`, limits |
| Catalog | `catalog/` | Products, customers, `PRODUCT_ICON_KEYS` |
| Auth, account | `auth/auth.ts`, `account/account.ts` | Login, session user, account edits |
| Admin | `admin/admin.ts`, `admin/admin-shop.ts` | Admin lists, filters, sorts, dashboard |
| Email | `email/email.ts` | `EMAIL_TYPES`, `EMAIL_TEMPLATE_DEFINITIONS` |
| Settings | `settings/settings.ts` | `settingSchemas`, `publicConfigSchema` |
| Audit | `audit/audit.ts` | Actions, categories, actor and target types |

`index.ts` re-exports each area file (`export * from './orders/order'`); the one line JSDoc sits on each definition.

## Rules

- Every export has a one line JSDoc.
- Add a field to the schema first, then use it on both sides.
- Constants both sides need (limits, deleted placeholders like `deletedCustomerEmail` and `DELETED_ACCOUNT_TEXT_REMOVED`, admin session hours) live here.
