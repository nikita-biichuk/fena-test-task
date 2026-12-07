# Database

PostgreSQL with Drizzle ORM. `infrastructure/database/`.

## Schema and migrations

- Tables live in `<module>.schema.ts` at the owning module's root (drizzle-kit reads `src/modules/*` and `src/infrastructure/*`).
- `pnpm --filter @fena-test-task/server-core db:generate` creates SQL in `packages/server-core/drizzle/`; review and commit it. `--custom` for hand written SQL (triggers, backfills, template text changes).
- Applied migrations are never edited.
- Drizzle runs each migration in a transaction, so `CREATE INDEX CONCURRENTLY` is impossible there and an index build blocks writes. Fine at this size; on a big database the statements are run by hand (documented in `packages/server-core/AGENTS.md`, Maintenance).
- Every pool connection uses `DateStyle=ISO,MDY` because cursors carry timestamps as text.

## Transactions

`TransactionRunner.run(fn)` with `transaction-context.ts` (AsyncLocalStorage). Repositories always use `DatabaseService.db`, which resolves to the open transaction or the pool. See [../architecture/concurrency.md](../architecture/concurrency.md).

## Keyset paging (`paging/keyset.ts`, `paging/cursor.ts`)

Every paged list uses `keysetPage`. Contract in `packages/shared/src/common/paging.ts`: `?cursor=&limit=` (1 to 100, default 20), answer `{ items, nextCursor, prevCursor }`, no totals, no OFFSET.

A repository passes:
- `scope` (names the list), `sort`, `dir`, every filter, `cursor`, `limit`;
- the sort column and the ID column with their SQL types (`KeysetColumn`; nullable columns say so, NULL sorts as largest);
- a `fetch` callback that runs its select with the `keys`, `keyset`, `orderBy` and `limit` the helper provides (safe to call twice: a nullable sort may take two calls).

Behaviour:
- Rows ordered by (sort column, ID) in one direction; next page compares (value, ID) with the last row; previous page reverses and flips back.
- One extra row says whether more exist.
- `cursor=last` reads the sort backwards from the end and answers the final page in normal order.
- A previous page that reaches the start with fewer than `limit` rows answers the real first page.
- The cursor (base64url JSON + checksum) binds sort, direction and a hash of scope and filters. A malformed cursor, or one made for another list, sort or filter, is 400 `INVALID_CURSOR`. "My" lists bind the customer ID as a filter.
- Sort values travel as text (`value::text`) so timestamps keep microseconds.

Adding a list or sort:
1. A `(sort column, id)` index (a filter index must end with `id`) in the schema plus a migration.
2. Add the list to `test/integration/cursor-paging.int.test.ts` (walks forward, back, from Last).
3. Add an `EXPLAIN` check to `cursor-paging-plans.int.test.ts` when the list has a filter index.

## SQL helpers (`sql.ts`)

`dayRange(column, from, to, tz)` (whole days in an IANA zone, bounds stay constants so indexes work), `withinLastDays`, `containsPattern` and `startsWithPattern` (escape `%` and `_`). Use them instead of hand built `ILIKE` strings.

## Purges (`purge.ts`)

`purgeInBatches` over `deleteBatchWhere`: `DELETE ... WHERE id IN (SELECT id ... LIMIT n FOR UPDATE SKIP LOCKED)`, one statement per batch, so concurrent runs take different rows. Used by `modules/maintenance`.

## Money and time columns

- Money: integer minor units (`*_minor` columns), never numeric floats.
- Timestamps: `timestamptz`; deadlines computed with the database clock.
