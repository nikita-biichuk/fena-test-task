import { asc, desc, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { ListPage, SortDirection } from '@fena-test-task/shared';
import { InvalidCursorError } from '../../errors';
import {
  decodeCursor,
  encodeCursor,
  type CursorBinding,
  type CursorBoundary,
  type KeysetType,
} from './cursor';

/** A column (or expression) a list is ordered by, with its SQL type. */
export interface KeysetColumn {
  expression: AnyColumn | SQL;
  type: KeysetType;
  /** True when the column may be NULL. A NULL sorts as the largest value: last ascending, first descending. */
  nullable?: boolean;
}

/** The key columns a keyset query must select, so the next cursors can be built from the rows. */
export interface KeysetKeys {
  cursorSortKey: string | null;
  cursorIdKey: string;
}

/** What a repository gets to run, once per range (once, unless the sort is nullable): the `select` fields, the keyset condition, the order and the number of rows to read. */
export interface KeysetQuery {
  /** Spread into the `select({...})`: the two key columns, as text. */
  keys: { cursorSortKey: SQL<string | null>; cursorIdKey: SQL<string> };
  /** The condition that skips the rows up to the cursor. Add it to the filters with `and(...)`. `undefined` on the first page. */
  keyset: SQL | undefined;
  /** Spread into `.orderBy(...)`. */
  orderBy: SQL[];
  /** Pass to `.limit(...)`: one more than the page, to learn whether another page exists (fewer on a second range, for the rows still missing). */
  limit: number;
}

/** What one list request needs to page by keyset. */
export interface KeysetRequest extends CursorBinding {
  cursor: string | undefined;
  limit: number;
}

/**
 * Keyset (cursor) paging for one list. Rows are ordered by (sort column, ID) in the requested
 * direction and the page after or before a boundary row is found by comparing (sort value, ID)
 * with the boundary's, never by `OFFSET`, so a page costs the same however deep it is and a row
 * inserted mid walk never makes another one repeat or vanish. The previous page reverses the
 * comparison and the order, then the rows are put back in order. `fetch` runs the repository's
 * select (filters, `keys`, `keyset`, `orderBy`, `limit`) and the answer is `{ items, nextCursor,
 * prevCursor }`, with `null` at either end. A bad cursor throws `InvalidCursorError`.
 *
 * The sort value travels as text (`value::text`) and is cast back, so timestamps keep their
 * microseconds. A NULL sorts as the largest value, which is also where Postgres puts it by default.
 *
 * Every condition is a plain row comparison or a `is null` / `is not null` test, so an index serves
 * it as an `Index Cond`. A nullable sort whose pages span the NULLs and the values is therefore read
 * in up to two ranges (`fetch` is called once per range, the second with the rows still missing),
 * because one `or` condition would lose the index condition and scan from the start of the index.
 */
export async function keysetPage<Row extends KeysetKeys>(options: {
  request: KeysetRequest;
  sort: KeysetColumn;
  id: KeysetColumn;
  fetch: (query: KeysetQuery) => Promise<Row[]>;
}): Promise<ListPage<Omit<Row, keyof KeysetKeys>>> {
  const { request, sort, id } = options;
  const nullable = sort.nullable === true;
  const boundary = request.cursor
    ? decodeCursor(request.cursor, request, { sortType: sort.type, idType: id.type })
    : undefined;
  if (boundary && boundary.sortKey === null && !nullable) throw new InvalidCursorError();

  const mode = boundary?.mode ?? 'after';
  const readDir: SortDirection =
    mode === 'after' ? request.dir : request.dir === 'asc' ? 'desc' : 'asc';
  const order = readDir === 'asc' ? asc : desc;

  const keys = {
    cursorSortKey: sql<string | null>`${sort.expression}::text`,
    cursorIdKey: sql<string>`${id.expression}::text`,
  };
  const orderBy = [order(sort.expression), order(id.expression)];
  const ranges = boundary ? keysetRanges(sort, id, boundary, readDir) : [undefined];
  let found: Row[] = [];
  for (const keyset of ranges) {
    const missing = request.limit + 1 - found.length;
    if (missing <= 0) break;
    found = found.concat(await options.fetch({ keys, keyset, orderBy, limit: missing }));
  }

  const hasMore = found.length > request.limit;
  const rows = found.slice(0, request.limit);
  if (mode === 'before') rows.reverse();

  const cursor = (next: CursorBoundary) => encodeCursor(request, next);
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) {
    // An empty page: the rows after (or before) the boundary are gone. Keep a way back that includes the boundary row.
    if (!boundary) return { items: [], nextCursor: null, prevCursor: null };
    const back = cursor({
      ...boundary,
      mode: mode === 'after' ? 'before' : 'after',
      inclusive: true,
    });
    return mode === 'after'
      ? { items: [], nextCursor: null, prevCursor: back }
      : { items: [], nextCursor: back, prevCursor: null };
  }
  const after = cursor({
    mode: 'after',
    sortKey: last.cursorSortKey,
    idKey: last.cursorIdKey,
    inclusive: false,
  });
  const before = cursor({
    mode: 'before',
    sortKey: first.cursorSortKey,
    idKey: first.cursorIdKey,
    inclusive: false,
  });
  // Reading forward, a page reached by cursor has rows before it; reading back, it has rows after it.
  const items = rows.map(withoutKeys);
  return {
    items,
    nextCursor: mode === 'after' ? (hasMore ? after : null) : after,
    prevCursor: mode === 'after' ? (boundary ? before : null) : hasMore ? before : null,
  };
}

/** The row without the two key columns the cursors were built from. */
function withoutKeys<Row extends KeysetKeys>(row: Row): Omit<Row, keyof KeysetKeys> {
  const copy: Partial<Row> = { ...row };
  delete copy.cursorSortKey;
  delete copy.cursorIdKey;
  return copy as Omit<Row, keyof KeysetKeys>;
}

/**
 * The conditions that, read one after the other in the order of the query, give the rows strictly
 * beyond the boundary when reading in `readDir` (the order of the query that runs, which for a
 * previous page is the reverse of the list's). One condition unless the sort is nullable and the
 * rows beyond the boundary hold both the values and the NULLs (NULLs are the largest value): then
 * the values come first when reading ascending, and the NULLs first when reading descending.
 */
function keysetRanges(
  sort: KeysetColumn,
  id: KeysetColumn,
  boundary: CursorBoundary,
  readDir: SortDirection,
): SQL[] {
  const greater = readDir === 'asc';
  const op = sql.raw(greater ? '>' : '<');
  const idOp = sql.raw(`${greater ? '>' : '<'}${boundary.inclusive ? '=' : ''}`);
  const type = sql.raw(sort.type);
  const idType = sql.raw(id.type);
  const idValue = sql`${boundary.idKey}::${idType}`;
  const column = sort.expression;

  if (boundary.sortKey === null) {
    // The boundary row has a NULL, the largest value: the NULLs after it, then (descending) every value.
    const nulls = sql`(${column} is null and ${id.expression} ${idOp} ${idValue})`;
    return greater ? [nulls] : [nulls, sql`(${column} is not null)`];
  }
  const value = sql`${boundary.sortKey}::${type}`;
  const beyond = boundary.inclusive
    ? sql`((${column}, ${id.expression}) ${idOp} (${value}, ${idValue}))`
    : sql`((${column}, ${id.expression}) ${op} (${value}, ${idValue}))`;
  // Ascending, the NULLs come after every value (a row comparison with a NULL is never true).
  return sort.nullable && greater ? [beyond, sql`(${column} is null)`] : [beyond];
}
