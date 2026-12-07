# Web app

`apps/web/`. React 19 SPA built with Vite, React Router (data mode, `RouterProvider`), TanStack Query and Table, Tailwind 4, shadcn/ui on Radix. Imports only `@fena-test-task/shared` from the repo. The rules are in `apps/web/AGENTS.md`; these files explain the structure.

| File | Covers |
| --- | --- |
| [structure.md](structure.md) | Feature-Sliced Design layers, slices, segments, where code goes |
| [data-and-errors.md](data-and-errors.md) | The HTTP client, queries and mutations, idempotency keys, errors, loading states |
| [ui-and-theme.md](ui-and-theme.md) | Theme tokens, colours, buttons, accessibility, shared components |
| [areas.md](areas.md) | Shop, checkout and order page, account area, login, admin panel, support button |

## Entry points

| What | File |
| --- | --- |
| Mount | `src/main.tsx` |
| Providers (query client, theme, toaster) | `src/app/index.tsx` |
| Route table, layouts, session guards | `src/app/routes/router.tsx`, `require-session.ts` |
| Theme tokens | `src/app/styles/index.css` |
| Contrast check | `scripts/contrast.ts` |

## Routes at a glance

- Shop: `/` (products), `/cart`, `/checkout`, `/orders/:orderId` (customer or guest with `#token=`).
- Login: `/login`, `/login/verify`, `/admin/login`, `/admin/login/verify`.
- Account: `/account` (overview), `/account/orders`, `/account/payments`, `/account/refunds`, `/account/settings`.
- Admin: `/admin` (dashboard) and `/admin/orders`, `/transactions`, `/refunds`, `/customers`, `/products`, `/coupons`, `/tickets`, `/emails`, `/audit`, `/settings`, `/templates`; loaded lazily.
