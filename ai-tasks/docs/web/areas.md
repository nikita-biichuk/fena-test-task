# Web areas

## Shop (`pages/shop/`, frame `widgets/storefront-layout`)

| Slice | Does |
| --- | --- |
| `products` | Product grid for the shopper's region (`GET /products?country=`); region picker and currency switch in the header for guests |
| `cart` | Cart from `localStorage`, server quote, remove with confirm |
| `checkout` | Email lookup (unknown email refused), coupon, quote with VAT and discount per line, place order with an idempotency key; tells the real payment window from `GET /config` |
| `order-detail` | Order page for a customer or a guest (`#token=` → `X-Order-Token`): pay (success or failure), polling, timeline, refund panel, reorder or buy again |

The storefront frame also renders the **Contact support** button (`widgets/storefront-layout/ui/contact-support.tsx`): fixed bottom right, lifted above toasts (`lib/use-toast-lift.ts`), opens a dialog with the form (`contact-support-form.tsx`). A guest types an email; a customer's comes from the session. A customer may link an order with `OrderCombobox` (searchable, loads pages as you scroll, server search). The sent view shows only the ticket number. Not shown in the admin area or on login pages.

## Login (`pages/auth/`, frame `widgets/auth-shell`)

`login` (request a link; same answer for every email), `login-verify` (reads the token from the fragment and POSTs it; maps suspended and invalid link codes). `/admin/login` uses the staff panel and is not linked from the shop.

## Account (`pages/account/`, frame `widgets/account-layout`)

| Slice | Does |
| --- | --- |
| `overview` | Paid orders, spent per currency, open refunds, pending orders banner, five latest orders |
| `orders`, `payments`, `refunds` | Cursor paged lists through `widgets/account-list` (`AccountListFrame`) |
| `settings` | Edit name, country, currency (`features/update-account`); read only email; delete account (type the email) |

On a phone the account nav opens in a `Sheet`.

## Admin (`pages/admin/`, frame `widgets/admin-layout`, loaded lazily)

| Slice | Does |
| --- | --- |
| `dashboard` | Stat cards with tinted tiles, orders by status, revenue per currency, shortcuts (refunds, tickets, queues) |
| `orders`, `order-detail` | List with filters; detail with items, payments, timeline, refund, and actions (expire, resend, refund) |
| `transactions` | Payment attempts |
| `refunds` | Queue: approve, reject (reason), simulate success or failure |
| `customers` | Status filter, edit, suspend (reason), unsuspend, delete |
| `products` | List, create, edit, icon picker |
| `coupons` | List and detail (holders, redemptions), create, expire, assign |
| `tickets`, `ticket-detail` | Open/closed/all; detail with Reply by email (`mailto:`), close, reopen; guest emails marked not verified |
| `emails` | Failed emails, retry one or all |
| `audit` | Audit log with filters |
| `settings`, `templates` | Settings in tabs; email templates with preview and reset |

Every admin page keeps its reads and writes in its own `api` segment. Lists use `AdminListView`, `DataTable` and `useListParams`; every reference in a table is a real link built by `shared/config/admin-links.ts`. The nav shows the open tickets count. On a phone the nav opens in a `Sheet`.
