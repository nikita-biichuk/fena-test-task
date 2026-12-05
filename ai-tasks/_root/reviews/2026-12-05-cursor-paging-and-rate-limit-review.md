# Review, HEAD (529951b, cursor paging and general rate limit), 2026-12-05

**Reviewed by**: claude-opus-5-5 (author on unknown model)
**Scope**: 126 files, branch vs main (only the last commit, 57e5330..529951b)
**Verdict**: Changes requested

## Summary
The commit moves every paged list onto one keyset helper (`keysetPage`) with bound, opaque cursors and matching `(sort, id)` indexes, and adds a per client general rate limit (300 reads and 60 writes a minute, keyed by the session, else the IP). The keyset core is correct: direction, ID tie breaks, NULLs as the largest value, reversal for Previous, inclusive cursors on an emptied page, and microsecond timestamps all hold, and the integration walks prove it on 11 of the 12 lists. No `OFFSET` and no `count(*)` are left. The cursor cannot leak another customer's rows, because the owner filter is always applied in SQL as well as hashed into the cursor. The headline gap is that the new coupon redemptions list is left out of the "every list" walk test, which AGENTS.md requires. There are also a few edge cases: an empty Previous page shows the "list is empty" state, nullable sorts lose their index condition, and the session lookup runs before the limit.

## Major

### 🟠 The new coupon redemptions list is not in the cursor walk test, `packages/server-core/test/integration/cursor-paging.int.test.ts:207`

**Status**: fixed (a `ListCase` for `/api/admin/coupons/<id>/redemptions` walks it forward and back with exactness, limit bounds and bad cursors, and replays its cursor on a second coupon for a 400 `INVALID_CURSOR`)
**Problem**: `packages/server-core/AGENTS.md` (Lists) says `cursor-paging.int.test.ts` walks every list forward and back, and "add a new list to the first". `GET /admin/coupons/:id/redemptions` is the one list this commit creates, and `beforeAll` already seeds 50 redemptions for `WALK01` (line 149). But the `lists` array never walks them. The only coverage is one single page assertion in `admin-catalog.int.test.ts:896`. Nothing proves the walk is exact with tied microsecond timestamps, that the limit bounds hold, that a bad cursor gets 400, or that a cursor from one coupon is refused on another coupon (`filters: { couponId }`).
**Why it matters**: This breaks a written AGENTS.md rule, and the one new list is the one the shared guarantees are not checked on. Because the rows are seeded but never used, this looks like an omission rather than a choice.
**Suggested fix**: Look up the `WALK01` coupon ID in `beforeAll` and add a `ListCase` for `/api/admin/coupons/<id>/redemptions` (variants `[{}]`). Add a refusal case that replays its cursor against a second coupon's redemptions path.

## Minor

### 🟡 An emptied Previous page renders as "this list is empty" and hides the way forward, `packages/server-core/src/infrastructure/database/keyset.ts:91`

**Status**: fixed (the server already answers an empty `before` page with a `nextCursor` that leads back; every web list frame now shows "Nothing is left on this page" with the pager and "Back to the first page" when an empty page has a cursor to either side, the empty state only when both are null; server, admin, customer and coupon card tests added)
**Problem**: When a `before` read finds no rows, the result is `{ items: [], nextCursor: <inclusive>, prevCursor: null }`. Every list frame treats `items.length === 0 && prevCursor === null` as the whole list being empty: `AdminListView` (`apps/web/src/widgets/admin-layout/ui/admin-list-view.tsx:82`), `CustomerListPage` (`apps/web/src/shared/ui/customer-list-page.tsx:86`) and `CouponRedemptions` (`apps/web/src/pages/admin/coupons/ui/coupon-redemptions.tsx:42`). They then show "Nothing waiting" or "No orders yet" with no pager, so the `nextCursor` the server sent is dropped. This happens when the whole previous page left the list while the reader sat on the next one. Examples: open refunds that the worker completed, or failed emails another admin retried.
**Why it matters**: The page makes a false claim ("There are no open refund requests") and is a dead end until the user clears the URL. D-16 promises the way back never dead ends; here the way forward does. The existing web test ("a page that emptied under the reader", `refunds.test.tsx:560`) covers only the `after` side.
**Suggested fix**: In `keysetPage`, when a `before` read is empty, nothing precedes the boundary, so return the first page instead (re-run the fetch without a keyset). The other option is to show the empty list state only when both cursors are null, and otherwise show "Nothing is left on this page" with the pager.

### 🟡 Nullable sorts lose the index condition, so deep pages scan from the start, `packages/server-core/src/infrastructure/database/keyset.ts:162`

**Status**: fixed (`keysetPage` reads a nullable sort in up to two ranges, values then NULLs or the reverse, each an `Index Cond`; the plans test seeds 40,000 failed emails and products and requires an `Index Cond` on a deep page and the way back in both directions, and fails on the old `or` condition)
**Problem**: For a nullable sort read ascending, the condition is `((col, id) > (v, id) or col is null)`. Postgres cannot use an OR as an index condition. I checked it on 200,000 rows with the same partial index as `email_outbox_failed_failed_at_idx`: the plan is `Index Only Scan ... Filter: (ROW(...) > ROW(...)) OR (failed_at IS NULL)` with no `Index Cond`, so it reads every row before the boundary. The read without the OR gets `Index Cond: (ROW(failed_at, id) < ...)`. This affects failed emails by `failedAt` (forward pages ascending, and Previous on the default descending order) and products by `category`. `cursor-paging-plans.int.test.ts` only explains orders and audit, which are both non null, so it cannot catch this.
**Why it matters**: D-16 and the helper's JSDoc say "a page costs the same however deep it is", which is not true for these sorts. The failed emails list is the one that can grow without bound.
**Suggested fix**: A failed row always has `failed_at`, so sort on it as non null, for example with `failed_at is not null` in the list filter and the partial index predicate. For a column that really is nullable, split the read into the non null range (index condition) followed by the NULL range only when the first part returns fewer than `limit + 1` rows. Add one nullable sort to the plans test.

### 🟡 The session lookup runs before the limit, so a flood with cookies still hits Postgres, `packages/server-core/src/infrastructure/security/general-rate-limit.ts:97`

**Status**: fixed (a request with a session cookie first pays into a per address cap of 10 times its limit in Redis, then the session is looked up through a 30 second per cookie cache; the lookup warning is logged once a minute at most; D-23 updated; tests count the Postgres reads)
**Problem**: `clientOf` calls `SessionService.identify` (one indexed `sessions` read) before `limiter.consume`. A client over its limit that keeps sending any `fena-test-task-session` cookie still costs one Postgres read per request before it gets its 429. Without a cookie, only Redis is touched. D-23 accepts "one indexed read per request that carries a cookie" but does not consider that the limit no longer protects the database from these requests.
**Why it matters**: The general limit is the first line against floods, and here the expensive step comes before the cheap refusal. Random cookies are free to send.
**Suggested fix**: Check the IP's blocked state first, and look up the session only when the IP is not blocked. Or keep a short lived (around 30 s) in process cache from session hash to session ID, so a repeated cookie costs nothing. Log the choice in D-23.

### 🟡 One rate limit test asserts nothing, and two new branches are untested, `packages/server-core/test/integration/general-rate-limit.int.test.ts:172`

**Status**: fixed (the 30 allowed calls assert `not.toBe(429)`; new tests cover the IP fallback when the lookup fails, and that the route throttler leaves routes without `@Throttle` uncounted)
**Problem**: `.expect((response) => response.status !== 429)` returns a boolean. Supertest fails a function assertion only when it throws or returns an `Error` (checked in `supertest/lib/test.js` `_assertFunction`), so the "30 allowed" half of the strict limit test is vacuous. Two new branches have no test at all. One is the fallback to the IP when the session lookup throws (`general-rate-limit.ts:115`). The other is the route throttler now skipping every route without `@Throttle({ default })` (`security.module.ts:41`); the old 600 a minute default is gone and no test pins that.
**Why it matters**: Both branches decide availability (Postgres trouble, double counting), and the test that claims the strict limit allows 30 would pass if it allowed 5.
**Suggested fix**: Use `expect(response.status).not.toBe(429)` inside the loop. Add a test that spies `SessionService.identify` (or the resolver) to reject and expects a 200 counted on the IP. Add a test that a route without `@Throttle` is not counted by the route throttler, for example a roomy general limit with more than 30 calls of a non session route from one address.

### 🟡 Two lists sit outside the cursor contract, one of them not logged, `packages/server-core/src/modules/catalog/catalog.controller.ts:18`

**Status**: fixed (recorded in D-16 of spec 7 with the reasons: the catalog is a small fixed set and holders are capped at 100 in the detail)
**Problem**: The spec 7 constraint says every list in the API uses cursor paging. `GET /api/products` (the shop catalog) still returns every product unpaged, and neither D-16 nor any other entry names it as an exception. D-16 does log the coupon holders list as kept, capped at 100 inside the detail, but an admin then has no way to see holder 101 onwards.
**Why it matters**: An unlogged exception to a spec constraint cannot be reviewed or overturned by the owner. The holders cap silently truncates a real list.
**Suggested fix**: Log the catalog exception in D-16 (the catalog is seeded and fixed size, and admins cannot create products), or page it. Consider giving holders the same `/redemptions` treatment (`/admin/coupons/:id/holders`).

### 🟡 A refused cursor on the redemptions card offers only "Try again", `apps/web/src/pages/admin/coupons/ui/coupon-redemptions.tsx:35`

**Status**: fixed (the card shows "Back to the first page" for `INVALID_CURSOR`; web test added)
**Problem**: An `INVALID_CURSOR` here falls into `LoadErrorAlert` ("We could not load the redemptions." with "Try again"). Retrying sends the same refused cursor again. The other lists show "Back to the first page" (`AdminListView`, `CustomerListPage`).
**Why it matters**: A stale or hand edited `?cursor=` on a coupon page is stuck. D-16 says a refused cursor in the URL offers "Back to the first page".
**Suggested fix**: Branch on `isApiError(query.error, 'INVALID_CURSOR')` like `AdminListView` and call `setCursor(null)`.

### 🟡 A 429 on a background refresh shows the generic text, `apps/web/src/widgets/admin-layout/ui/admin-list-view.tsx:98`

**Status**: fixed (`AdminListView` uses `rateLimitedMessage` in the refresh alert; web test added)
**Problem**: When a refetch fails while data is on screen (for example the 3 s polling of the refunds queue), the alert always reads "The {noun} could not be refreshed". A 429 does not go through `rateLimitedMessage`.
**Why it matters**: `apps/web/AGENTS.md` says a 429 shows one message wherever it lands.
**Suggested fix**: Use `isRateLimited(query.error) ? rateLimitedMessage(query.error) : ...` in that branch.

## Nits
- ⚪ `packages/server-core/src/infrastructure/security/security.module.ts:4`: deep import of `@nestjs/throttler/dist/throttler.constants`. `THROTTLER_LIMIT` is not part of the public API and only works because the package has no `exports` map. Pin the key in one local constant with a comment, or add a small test that `@Throttle({ default })` still sets it, so a throttler upgrade fails loudly. **Status**: fixed (comment pinning the deep import; the new `@Throttle` test fails loudly if a throttler upgrade changes the key)
- ⚪ `packages/server-core/drizzle/0008_cursor_paging_indexes.sql:15`: `customers_email_idx (email, id)` and `coupons_code_idx (code, id)` sit beside existing unique indexes on `email` and `code`, which already give a total order. The migration also drops and rebuilds hot indexes without `CONCURRENTLY`, which is fine here but worth a note before real data. **Status**: skipped (the migration is already shipped and the unique indexes alone are not proven to serve the `(value, id)` row comparison as an index condition; the `CONCURRENTLY` note belongs to a real data migration, not this one)
- ⚪ `packages/server-core/src/infrastructure/security/general-rate-limit.ts:117`: during a Postgres outage, every request with a cookie logs a warning. Consider sampling the log or logging once per interval. **Status**: fixed (warning at most once a minute, with the count of failures since the last)
- ⚪ `apps/web/src/pages/account/orders/ui/my-orders-page.tsx:19`: the "Refund requested" badges now come from the first 20 refunds (previously 50), so an order with an older open refund loses its badge sooner. **Status**: skipped (the badge is a hint, the order page itself reads the order's refund; raising it needs a limit parameter through the refund keys and queries for little gain)
- ⚪ `packages/server-core/src/infrastructure/database/cursor.ts:53`: timestamp keys rely on Postgres' default `DateStyle` (ISO). A non ISO `DateStyle` on the server would make every timestamp cursor 400. Setting `DateStyle` on the pool connection, or encoding epoch microseconds, removes the dependency. **Status**: fixed (every pool connection opens with `DateStyle=ISO,MDY`; a test sets the database to `SQL, DMY` and checks the pool still reads ISO)

## Strengths
- `keysetPage` is one small helper that gets the hard parts right: a total order through the ID, NULLs as the largest value in both directions (matching Postgres' default ordering, so plain indexes serve both), Previous by reversing the comparison and the rows, and `::text` keys that keep microseconds. The walk tests deliberately use timestamps that differ only in microseconds, ties and NULLs, rows inserted mid walk on both sides of a tied boundary, and an emptied page.
- Cursor safety holds up. The checksum is honestly described as not a secret. Every key is type checked before it reaches SQL, the length is capped at 1,024, the cursor is bound to scope, sort, direction and filters, and the owner and coupon filters are always applied in SQL as well, so a forged cursor can only move within the caller's own list.
- The general limit keys on a validated session, not the raw cookie, and a test proves that a made up cookie buys no budget. The limit uses the existing Redis script, so it fails open and holds across instances, and both are tested with two app instances.

## Test coverage
Ran `general-rate-limit.int.test.ts`, `cursor-paging.int.test.ts`, `cursor-paging-plans.int.test.ts` and `cursor.test.ts`: 65 of 65 pass. The walks cover 11 of the 12 lists in every sort and direction, plus invalid cursors, limit bounds, inserts mid walk and an emptied `after` page. The web tests cover the cursor in the URL, reload, a refused cursor and the 429 message.

Gaps:
- The coupon redemptions list is not walked (the Major above).
- The plans test explains only orders and audit, so nullable sorts, `lower(name)`, the partial indexes and the my lists are unproven.
- No server or web test covers an empty `before` page.
- The session lookup failure fallback and the route throttler skip are untested.
- One strict limit assertion is vacuous.
