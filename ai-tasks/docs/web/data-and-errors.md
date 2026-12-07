# Data fetching and errors (web)

## HTTP client (`shared/api/`)

- `http-client.ts` is the only place that calls `fetch`: base URL from `VITE_API_URL`, JSON, `credentials: 'include'` (the session cookie is `httpOnly`, the app never sees a token).
- Every failure becomes a typed `ApiError` carrying the server's problem `code` (`api-error.ts`). Code switches on `code`, never on messages.
- `query-client.ts` holds the one `QueryClient`.

## Reads

- Shared reads live in `entities/<x>/api`: `<x>-keys.ts` (key factory) and `<x>-queries.ts` (`queryOptions(...)` per read). Use `useQuery(orderQueries.detail(id))`.
- Infinite lists use `infiniteQueryOptions` (the ticket form's order combobox: `orderQueries.choices(search)`).
- A page's own reads live in its `api` segment.
- Lists keep `cursor`, `limit`, sort and filters in the URL (`shared/lib/use-list-params.ts`, `usePagingParams`); the first page of the default size has no query string.

## Writes

- One `useMutation` per user action. Shared ones in `features/<action>/api/<action>-mutation.ts`; a page's own in its `api` segment.
- Invalidate the entity keys the write affects.
- Writes that need an `Idempotency-Key` (place order, pay, refund request, admin order actions, create ticket) use `shared/lib/use-idempotency-key.ts`: a random key kept across a retry after a lost answer (`NETWORK_ERROR`) or a 409 `REQUEST_IN_PROGRESS` while the request is unchanged, a new key for a new action.

## Polling

- Order page: every 5 s while pending, every 1 s past the deadline (so expiry shows quickly).
- Refunds: while a refund is moving.

## Errors shown to people

- A 429 always reads the same (`rateLimitedMessage`; minutes from `Retry-After` for a long wait).
- `commonApiErrorMessage` (options `notFound`, `fallback`, `sessionEnded`) is the base of every page's message function, error toast and `LoadErrorAlert`.
- Field errors: `hasFieldErrors(error, fields?)` decides whether the form shows them beside fields; only what it does not cover becomes a toast or alert.
- Toasts (`@/shared/ui/sonner`): short results; success toasts go after 6 s, error toasts stay until closed.

## Loading and failed loads

Every screen that reads data shows a skeleton shaped like its content (`LoadingRegion` from `shared/ui/skeleton-shapes`; `TableSkeleton` for admin lists, `ListRowSkeleton` for account lists) and on failure `LoadErrorAlert` with "Try again".

## Routing errors

The router has `RootErrorBoundary` and per area `AreaErrorBoundary`, so a crashing page keeps its layout. A route with a `loader` needs `HydrateFallback`.

## Session

`entities/session` reads `GET /api/auth/me` (never an error for a visitor). Guarded routes use the `requireSession` loader, which redirects to `/login` or `/admin/login` with `?next=` (always through `safeNext`). Login tokens arrive in the URL fragment and are POSTed by the verify page.

## Cart

`entities/cart`: product IDs and quantities in `localStorage` (`shared/lib/local-store`). Prices always come from the server's quote. A guest's region pick lives in `entities/session` (`useShopper()`).
