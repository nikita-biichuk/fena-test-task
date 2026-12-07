# Admin module

`modules/admin/`. Every `/api/admin/*` route. API only. Owns no tables: thin controllers grouped by area that call the owning module's exported service. Only the roots import it.

## Rules for every admin route

- Under `/api/admin`, `@UseGuards(AdminGuard)`. `test/integration/admin-access.int.test.ts` reads every route from the running app and proves 401 for a visitor and 403 for a customer.
- Writes are methods of the owning service and audit before and after values in the same transaction, with `adminActor(principal)`.
- Lists use `keysetPage` with `cursor`, `limit`, `sort`, `dir` and filters from shared schemas.
- Day filters take `from`, `to` and `tz` (IANA zone from the browser); `dayRange` reads whole days in that zone.
- Admins count against the general rate limit too.

## Areas

| Folder | Routes | Calls |
| --- | --- | --- |
| `dashboard/` | Figures: orders by status, conversion, refund rate, failed emails, revenue per currency, shortcuts | Orders, refunds (`netByCurrency`), outbox, tickets counts |
| `orders/` | List, detail, and actions `expire`, `resend-confirmation`, `refund` (each with an `Idempotency-Key` scoped `admin.orders.<action>`, answering `{ action, orderId }`) | `OrdersAdminService`, `OrderLifecycleService.expireByAdmin`, `ConfirmationResendService`, `RefundsService.requestForCustomer` |
| `refunds/` | Queue (oldest first, filter by status, customer, order), approve, reject (reason), simulate success or failure | `RefundsService`, `RefundDecisionsService` |
| `catalog/` | Customers: list (status filter), edit, suspend (reason), unsuspend, delete. Products: list, create, edit, stock | `CustomerLifecycleService`, `AccountEditService`, `AccountDeletionService`, `CatalogService` |
| `coupons/` | List, detail with holders (capped at 100) and redemptions, create, expire, assign | `CouponsAdminService` |
| `tickets/` | List, counts, detail, close, reopen | `TicketsAdminService` |
| `emails/` | Failed emails list (type filter), retry one, retry all (200 at most) | `OutboxService` |
| `audit/` | Audit log | `AuditService.list` |
| `settings/` | Settings, email templates (edit, preview, reset) | `SettingsService`, `EmailTemplatesService` |
| `queues/` | Bull Board at `/api/admin/queues`, read only (writes 405) | BullMQ |
| `common/` | Shared helpers (person display) | |

## Cross links

Admin lists take ID filters so every reference in the UI is a real link: orders by `customerId`, `couponId`, `productId`, status `completed`; transactions and refunds by `customerId`, `orderId`; customers and products by `id`. Each filter has an index ending with `id` (`admin-link-filters.int.test.ts`, `cursor-paging-plans.int.test.ts`).

## Admin sessions

12 hour sliding, 24 hours maximum from login. Admin login is `/admin/login` (no link from the shop).
