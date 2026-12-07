# Testing

Every change passes `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, plus `pnpm e2e` when it touches a user flow. CI (`.github/workflows/ci.yml`) runs the five as `check` and e2e as its own job.

## Kinds

| Kind | Where | Runs against |
| --- | --- | --- |
| Domain unit tests | beside the code (`*.test.ts` in `domain/`) | Nothing: pure functions |
| Backend integration | `packages/server-core/test/integration/*.int.test.ts` | Real Postgres, Redis and Mailpit in Docker (Testcontainers), through HTTP with Supertest |
| Web | `apps/web/test/routes/`, and unit tests beside components | jsdom with `mockApi` replacing `fetch` |
| End to end | `tools/e2e/tests/*.e2e.ts` | A real browser and the full stack (compose, its own database, api, worker, web) |
| Lint proofs | `tools/lint-tests/` | ESLint and Steiger rules really fire |
| Contrast | `apps/web/scripts/contrast.test.ts` | Theme tokens and email colours |

## Backend integration tests

- One container set per run; each file gets its own database (copied from a migrated template) and Redis database number through `createTestEnvironment`, and must call its `cleanup`.
- `createApiTestApp` (`test/helpers/app.ts`) lifts the general and ticket rate limits; a test of a limit overrides the token through `customize`.
- Act like the browser with `browserRequest` (`test/helpers/http.ts`), or OriginGuard refuses state changing requests.
- `createShopHarness` builds customers, products and orders quickly; Mailpit helpers read sent mail.
- Races are tested with two connections at once (pay versus expiry, two admins on one refund, deletion versus ticket send).
- `cursor-paging.int.test.ts` walks every list; `cursor-paging-plans.int.test.ts` checks `EXPLAIN` plans for indexes.
- Tests use the SWC transform (`scripts/swc-options.mjs`); without it Nest DI by class type breaks.

## Web tests

- `mockApi` (`test/helpers/api.ts`) keys answers by method and path with the query string; `renderAt(path)` renders the router at a path.
- Wait on what the screen shows (an enabled button, `aria-selected`) before acting; `router.state` runs ahead of the DOM.
- `localStorage` is cleared after each test.

## End to end

| Journey | Covers |
| --- | --- |
| `shopper-journey` | Browse, switch region, checkout with a coupon, pay, confirmation in Mailpit |
| `account-refund-journey` | Magic link login, orders and payments, request a refund |
| `admin-journey` | Dashboard, refund approval, orders, audit log, theme |
| `support-ticket-journey` | Guest ticket, confirmation in Mailpit, admin closes it |
| `expiry-journey` (`@slow`) | An order expires on its own (only in `pnpm e2e:full`) |

`pnpm e2e:headed` runs them in a visible slowed browser.
