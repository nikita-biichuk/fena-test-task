# Web structure (Feature-Sliced Design)

Checked by Steiger (`pnpm --filter @fena-test-task/web lint:fsd`, part of `pnpm lint`, fails on warnings).

## Layers (import only downward)

`app → pages → widgets → features → entities → shared`

| Layer | Holds | Examples |
| --- | --- | --- |
| `app` | Providers, router, global styles | `app/routes/router.tsx`, `app/styles/index.css` |
| `pages` | One slice per screen, grouped by area | `pages/shop/checkout`, `pages/admin/refunds` |
| `widgets` | Composed blocks used by several pages | `storefront-layout`, `admin-layout`, `account-layout`, `account-list`, `auth-shell` |
| `features` | A user action used by two or more pages | `features/auth/log-out`, `features/auth/request-login-link`, `features/update-account` |
| `entities` | A business thing: its types, reads, small UI | `entities/order`, `entities/refund`, `entities/ticket`, `entities/session`, `entities/cart` |
| `shared` | No business meaning: HTTP client, helpers, shadcn UI | `shared/api`, `shared/lib`, `shared/ui`, `shared/config` |

## Slices and groups

- Each slice exposes only `index.ts`; import it by its full path (`@/pages/shop/cart`).
- `pages/` and `features/` use group folders (`pages/shop`, `pages/account`, `pages/auth`, `pages/admin`, `features/auth`) that hold no code and no `index.ts`. Slices in the same group never import each other.
- Entities never import each other; the one exception is the `@x` public API `entities/product/@x/order` (the product icon on an order line).

## Segments (same names everywhere)

`ui` (components), `model` (types, state, form schemas, hooks), `api` (server calls), `lib` (pure helpers), `config` (constants, labels). The `app` layer also has `routes` and `styles`. Never `components`, `hooks`, `types` or `utils`.

## Where code goes

1. Code one page uses lives in that page's segments.
2. When two or more pages use it, move it to the lowest fitting layer: an action to `features/`, a business thing to `entities/`, a composed block to `widgets/`.
3. A feature or entity with one user is a page segment instead (Steiger's `insignificant-slice` fails otherwise).
4. Anything without business meaning (a formatter, a spinner, an email field) goes to `shared/`.
5. No file is copied between pages; files stay under 250 lines of code.

## Contracts

- `entities/<x>/model/types.ts` re-exports the entity's zod schemas and types from shared.
- A page slice without an entity (most admin pages) imports contracts straight from `@fena-test-task/shared`.

## Tests

- Page and flow tests live in `apps/web/test/` (outside the layers, Steiger never sees them): `test/routes/`, `test/helpers/` (`mockApi`, `renderAt`).
- A unit test of one file sits next to it.
