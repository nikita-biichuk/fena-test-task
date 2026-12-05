# apps/web

## Overview

The React SPA: storefront, customer account and `/admin`. Built with Vite, React Router, Tailwind and shadcn/ui, organised by Feature-Sliced Design (FSD) and checked by Steiger. It may import `@fena-test-task/shared` and nothing else from the repo.

## Key files

| File                        | Owns                                                                         |
| --------------------------- | ---------------------------------------------------------------------------- |
| `src/main.tsx`              | mounts the app                                                               |
| `src/app/routes/router.tsx` | route table, layouts per area, session guards (`require-session.ts` loaders) |
| `src/app/styles/index.css`  | Tailwind and shadcn theme tokens                                             |
| `steiger.config.ts`         | FSD lint config                                                              |
| `components.json`           | shadcn generator config (outputs into `src/shared/ui`)                       |

## Commands

```bash
pnpm --filter @fena-test-task/web dev          # Vite dev server, loads apps/web/.env
pnpm --filter @fena-test-task/web test
pnpm --filter @fena-test-task/web lint:fsd     # Steiger; part of the root `pnpm lint`
pnpm dlx shadcn@latest add <component>   # run inside apps/web
```

## Conventions

Full table in `docs/initial-decisions.md` (Frontend layout). The short version:

- Layers: `app / pages / widgets / features / entities / shared`. Each slice exposes only `index.ts`.
- Slice groups (FSD v2.1): `pages/` and `features/` hold group folders by area, `pages/shop` (`products`, `cart`, `checkout`, `order-detail`), `pages/account` (`info`, `orders`, `payments`, `refunds`), `pages/auth` (`login`, `login-verify`), `pages/admin` (`dashboard`, `orders`, `order-detail`, `transactions`, `refunds`, `customers`, `products`, `coupons`, `emails`, `audit`, `settings`, `templates`), plus `pages/not-found`, and `features/auth` (`log-out`, `request-login-link`). A group folder holds no code and no `index.ts`, only slices; each slice has its own `index.ts` and is imported by its full path (`@/pages/shop/cart`); slices in the same group never import each other (Steiger enforces it, proven in `tools/lint-tests`). Entities and widgets stay flat.
- Where code lives (FSD 2.1, pages first): code one page uses lives in that page's segments (`ui/` split into small components, `api/` for its queries and mutations, `model/` for its form schemas, state and hooks, `lib/` for page helpers, `config/` for constants); code two or more pages use moves to the lowest fitting layer (an action to `features/`, a business thing to `entities/`, a composed block to `widgets/`), so a feature or entity with one user is a page segment instead (Steiger's `insignificant-slice` fails CI otherwise); nothing without business meaning (a formatter, a spinner, an email field) sits in a page or an entity, it goes to `shared/`; no file is copied between pages. Steiger runs with every recommended rule, and a file stays under 250 lines of code.
- Segments, same names everywhere: `ui` (components), `model` (types, state), `api` (server calls), `lib` (pure helpers), `config` (constants); the `app` layer also uses `routes` and `styles`. Never `components`, `hooks`, `types` or `utils`.
- `shared/api` holds the one HTTP client and the `QueryClient`, and is the only place that calls `fetch`.
- `entities/<x>/model/types.ts` re-exports the entity's zod schemas and types from `@fena-test-task/shared`.
- A page slice that has no entity (most admin pages) imports its contracts straight from `@fena-test-task/shared`; where an entity exists (`entities/audit`), import them through it.
- Reads shared by two or more pages live in `entities/<x>/api`: `<x>-keys.ts` (query key factory) and `<x>-queries.ts` (`queryOptions(...)`). Writes shared by two or more pages live in `features/<action>/api/<action>-mutation.ts`, one `useMutation` per user action, invalidating the entity keys it affects; features are named for the action (`pay-order`), not the entity. A page's own reads and writes follow the placement rule above.
- Entities never import each other; compose them in a widget or feature. The one exception is an `@x` public API (`entities/product/@x/order`, for the product icon on an order line).
- Auth: `entities/session` reads who is logged in (`GET /api/auth/me`, never an error for a visitor); the `fena-test-task-session` cookie is httpOnly and the client sends it with `credentials: 'include'`, so it never touches a token. Guarded routes use the `requireSession` loader, which redirects to `/login` or `/admin/login` with `?next=`; always pass `next` through `safeNext`. Login link tokens arrive in the URL fragment and are POSTed by the page.
- The login mutations are in `pages/auth/login-verify`; `widgets/auth-shell` is the frame and copy both login pages share. Features with two or more users (`log-out`, `request-login-link`) stay features.
- Shopping (spec 4): `entities/cart` is the browser cart (`localStorage`, product and quantity only, via `shared/lib/local-store`); `entities/session` also owns the guest's region pick and `useShopper()` (a customer's own country and currency, else the pick, GB by default). Prices are only ever formatted here (`formatMoney`), the server quotes them. A guest's private order token lives in the URL fragment (`/orders/:id#token=...`) and is sent as the `X-Order-Token` header. Checkout, cart, order and "My orders" mutations stay in their pages (single user). The place order mutation sends a random `Idempotency-Key` and keeps it only when no answer came (`NETWORK_ERROR`) and the request is unchanged. My orders, My payments and My refunds page by cursor: `useCursorParam` (`shared/lib/use-list-params`) keeps `?cursor=` in the URL (the first page has no query string), `CustomerListPage` shows Previous and Next (`CursorPager` in `shared/ui`, each disabled at its end), and the entity queries (`orderQueries.list(cursor)`) key on the cursor.
- Payments (spec 5): the order page (`pages/shop/order-detail`) owns the pay, reorder and "track your orders" mutations and the polling (5 s while pending, 1 s past the deadline); the pay mutation sends a random `Idempotency-Key` and keeps it only when no answer came. Reorder fills the cart (`useCart().replace`) and opens checkout with the plan in the router state (`reorderHandoffState` and `readReorderHandoff` in `entities/order/lib/reorder-handoff.ts`). `entities/payment` reads My payments (`/account/payments`); the timeline query and `OrderTimeline` live in `entities/order`. `features/auth/request-login-link` is shared by the login pages and the order page.
- Refunds (spec 6): `entities/refund` reads the customer's refund list, the refund of one order and the admin queue (`refundQueries`, polling while a refund is moving) and has the status badges (the customer one never shows a failed attempt). The order page (`pages/shop/order-detail`) owns the request mutation and `RefundPanel` (confirm dialog, one random `Idempotency-Key` kept only when no answer came, like pay); `pages/account/refunds` is `/account/refunds`; `pages/admin/refunds` is the admin queue at `/admin/refunds` (the spec 7 widgets: `AdminPageHeader`, `ListFilters`, `AdminListView` and `useListParams`, with `DataTable`; filter and page in the URL, approve, reject with a required reason, the two Simulate buttons), whose mutations live in that page. `shared/ui` also has `table`, `dialog` and `textarea`.
- Product icons: `entities/product` owns `ProductIcon` (the chosen Lucide icon, else the category icon, with the category written out for screen readers; used by the shop, cart, order lines and the admin list) and `ProductIconPicker` (a popover with a search field and a `ToggleGroup` grid of the curated keys, arrow keys and Enter; used by the create and the edit dialog). `entities/order` shows a line's icon through the `@x` public API `entities/product/@x/order` (the one allowed entity to entity import). Keys live in `PRODUCT_ICONS` (`entities/product/config`), typed over the shared list, so a new key must get a component and a label. The create dialog (`CreateProductDialog`) and its form model (`create-product-form.ts`) live in `pages/admin/products` and share `ProductFields` with the edit dialog; a taken name is shown as the name field's error.
- Admin panel (spec 7): the pages under `pages/admin` (`dashboard`, `orders`, `order-detail`, `transactions`, `emails`, `settings`, `templates`, `customers`, `products`, `coupons` (list and detail, one slice: they share the badge and the cache refresh) and `audit`) each keep their reads and writes in their own `api` segment, and share `entities/audit` (labels, metadata view), `shared/ui/data-table` (TanStack Table, server side sort: a column sorts only with `enableSorting: true` and an ID the server knows), `shared/lib/use-list-params` (`cursor`, sort and filters in the URL, every change a history entry so Back and reload work; a filter or sort change drops the cursor, which goes back to the first page; `listPath` builds the request path) and, from `widgets/admin-layout`, `AdminPageHeader`, `ListFilters`, `SearchField`, `SelectFilter`, `CurrencyFilter`, `DateRangeFilter`, `AdminListView` (loading, error, empty and `CursorPager`: Previous and Next, no page numbers or totals, "Back to the first page" for a refused `INVALID_CURSOR`; an empty page that still has a cursor to either side is not an empty list: it shows `EmptyPageNotice` ("Nothing is left on this page", "Back to the first page") above the pager, in every list frame, and the coupon redemptions card does the same; a refresh that fails with a 429 shows the shared 429 message) and `AdminDetailFrame` (the detail page's loading, not found and error states). Selects are native (`shared/ui/native-select`). The template preview is the server's rendering (`POST /admin/templates/:type/preview`), shown as the sanitised HTML it returns. Bull Board is a plain link (`queuesBoardUrl`) to the API page, opened in a new tab. The admin nav row must stay `relative` as well as `overflow-x-auto`, or its screen reader text widens the page on a phone. Tests: `src/app/routes/admin-*.test.tsx` (`mockApi` keys ending in `*` match by prefix).
- `shared/ui` is shadcn components only (plus `theme-toggle`, `data-table`, `cursor-pager`, `date-time`, `list-row-link`, `customer-list-page`, `empty-page-notice`, `load-error-alert`, `error-alert` (the one destructive alert), `email-field`, `spinner`, `dialog-submit` and `dialog-actions` (Cancel plus the main button of a dialog)), `shared/lib` holds the groups `time/` (`formatDateTime`, `formatAge`, the order countdown) and `format/` (`formatRate`, `initialsOf`, price input text), plus `use-mutation-dialog`, `use-idempotency-key` and the theme (`theme.ts`, `use-theme.ts`), `shared/config` holds env (`import.meta.env` validated once by a zod schema in `env.ts`: `VITE_API_URL`, default `http://localhost:8888/api`; the api allows the web origin with credentials, so the client sends `credentials: 'include'`), route paths and the country and currency display labels.
- A 429 shows one message wherever it lands: `rateLimitedMessage` in `shared/api/api-error.ts` ("Too many requests, try again in a moment."; a long strict wait says minutes from `Retry-After`). `commonApiErrorMessage`, every page's message function and `LoadErrorAlert` (pass it the query `error`) go through it; a new message function must too.
- A route with a `loader` (the session guard) has `HydrateFallback: RouteFallback` on it or on a route above it, or React Router warns on the first visit (`hydrate-fallback.test.tsx` fails on it).
- The `@/` alias points at `src/`.
- Colors come only from theme tokens (`bg-primary`, `text-muted-foreground`, `border-border`). No literal colors (`text-[#4535]`) and no palette classes (`bg-blue-500`); lint enforced. Change the palette in `src/app/styles/index.css`.
- Themes: light, dark and system (default), stored as `fena-test-task.theme` in `localStorage` and applied as the `dark` class on `<html>`. A small inline script in `index.html` sets the class before first paint, `initTheme()` (called in `main.tsx`) follows OS changes, and `ThemeToggle` sits in the storefront header and the admin sidebar. Every color must work in both themes, so use tokens only. One base rule in `index.css` gives every enabled clickable control a pointer cursor (disabled ones `not-allowed`); do not add `cursor-*` classes to components.
- The storefront has no link to the admin login; admins type `/admin/login`.

## Gotchas

- Steiger runs with `--fail-on-warnings`, so FSD warnings fail CI.
- Component tests fake the API with `mockApi` (`src/app/routes/test-api.ts`, which also exports `renderAt(path)`), which replaces `fetch`; keys include the query string (`GET /products?country=GB`). `localStorage` is cleared after each test. `vitest.config.mts` sets `VITE_API_URL=/api` for tests, which is the base `mockApi` strips.
- The shadcn CLI may install an npm package named `cn` and rewrite imports to it; use `@/shared/lib/utils` instead and remove the package.
- Test files are ignored by Steiger; `shared/config/test-setup.ts` is the Vitest setup.

## Agent skills

- [feature-sliced-design](../../.agents/skills/feature-sliced-design/): `feature-sliced/skills`, FSD layers, slices, segments (this file wins where they differ)
- [tanstack-query](../../.agents/skills/tanstack-query/): `tanstack-skills/tanstack-skills`, query options, keys, mutations, invalidation
- [tanstack-table](../../.agents/skills/tanstack-table/): `tanstack-skills/tanstack-skills`, admin data tables
- [react-router](../../.agents/skills/react-router/): `remix-run/react-router`, routing (this app uses data mode with `RouterProvider`, not framework mode)

User level skills that also apply: `shadcn`, `web-design-guidelines`. MCP servers: TanStack docs (recommended).

UI pages are designed with the user level `ui-ux-pro-max` and `frontend-design` skills (load both before building or reshaping a page), keeping the existing shadcn theme.

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`
- `ai-tasks/_root/0003-auth/spec.md`
- `ai-tasks/_root/0004-catalog-and-ordering/spec.md`
- `ai-tasks/_root/0005-payments-and-lifecycle/spec.md`
- `ai-tasks/_root/0006-refunds/spec.md`
- `ai-tasks/_root/0007-admin-panel/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
