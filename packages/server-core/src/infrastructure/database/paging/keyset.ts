import { asc, desc, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { LAST_PAGE_CURSOR, type ListPage, type SortDirection } from '@fena-test-task/shared';
import { InvalidCursorError } from '../../errors';
import {
  decodeCursor,
  encodeCursor,
  type CursorBinding,
  type CursorBoundary,
  type KeysetType,
} from './cursor';

export interface KeysetColumn {
  expression: AnyColumn | SQL;
  type: KeysetType;
  /** A NULL sorts as the largest value: last ascending, first descending. */
  nullable?: boolean;
}

export interface KeysetKeys {
  cursorSortKey: string | null;
  cursorIdKey: string;
}

export interface KeysetQuery {
  keys: { cursorSortKey: SQL<string | null>; cursorIdKey: SQL<string> };
  /** `undefined` on the first page. */
  keyset: SQL | undefined;
  orderBy: SQL[];
  /** One more than the page, to learn whether another page exists. */
  limit: number;
}

export interface KeysetRequest extends CursorBinding {
  cursor: string | undefined;
  limit: number;
}

// A page costs the same however deep it is, and a row inserted mid walk never makes another repeat
// or vanish. The previous page reverses the comparison and the order, then the rows are put back in
// order. A previous page that reaches the start with fewer rows than the limit answers the real
// first page instead, so every page with no previous page is the bare first page and the overlap
// sits between it and the page after it.
// The last page reads the sort backwards from its end with no condition, so it costs the same as
// the first: the rows come back in reverse and are put right, like a previous page. The reserved
// cursor carries nothing, so it can only ever be read against the sort, direction and filters of
// its own request.
// The sort value travels as text (`value::text`) and is cast back, so timestamps keep their
// microseconds.
// Every condition is a plain row comparison or an `is null` test, so an index serves it as an
// `Index Cond`. A nullable sort whose pages span the NULLs and the values is read in up to two
// ranges (`fetch` is called once per range), because one `or` condition would lose the index
// condition and scan from the start of the index.
export async function keysetPage<Row extends KeysetKeys>(
  options: KeysetOptions<Row>,
): Promise<ListPage<Omit<Row, keyof KeysetKeys>>> {
  const { request, sort, id } = options;
  const { mode, boundary, readDir } = pageModeOf(request, sort, id);
  const keys = {
    cursorSortKey: sql<string | null>`${sort.expression}::text`,
    cursorIdKey: sql<string>`${id.expression}::text`,
  };
  const read = (keysets: (SQL | undefined)[], dir: SortDirection) =>
    readRanges(options, keys, keysets, dir);

  const ranges = boundary ? keysetRanges(sort, id, boundary, readDir) : [undefined];
  const { rows, hasMore } = cut(await read(ranges, readDir), request.limit);
  if (mode !== 'after') rows.reverse();

  if (mode === 'before' && !hasMore && rows.length > 0 && rows.length < request.limit) {
    const firstPage = cut(await read([undefined], request.dir), request.limit);
    const first = { mode: 'after' as const, boundary: undefined };
    return pageResult(request, firstPage.rows, first, firstPage.hasMore);
  }
  return pageResult(request, rows, { mode, boundary }, hasMore);
}

interface KeysetOptions<Row extends KeysetKeys> {
  request: KeysetRequest;
  sort: KeysetColumn;
  id: KeysetColumn;
  fetch: (query: KeysetQuery) => Promise<Row[]>;
}

type PageMode = CursorBoundary['mode'] | 'last';

interface PagePosition {
  mode: PageMode;
  boundary: CursorBoundary | undefined;
}

function pageModeOf(
  request: KeysetRequest,
  sort: KeysetColumn,
  id: KeysetColumn,
): PagePosition & { readDir: SortDirection } {
  const last = request.cursor === LAST_PAGE_CURSOR;
  const boundary =
    request.cursor && !last
      ? decodeCursor(request.cursor, request, { sortType: sort.type, idType: id.type })
      : undefined;
  if (boundary && boundary.sortKey === null && sort.nullable !== true)
    throw new InvalidCursorError();

  const mode: PageMode = last ? 'last' : (boundary?.mode ?? 'after');
  const readDir: SortDirection =
    mode === 'after' ? request.dir : request.dir === 'asc' ? 'desc' : 'asc';
  return { mode, boundary, readDir };
}

async function readRanges<Row extends KeysetKeys>(
  options: KeysetOptions<Row>,
  keys: KeysetQuery['keys'],
  keysets: (SQL | undefined)[],
  dir: SortDirection,
): Promise<Row[]> {
  const { request, sort, id } = options;
  const order = dir === 'asc' ? asc : desc;
  const orderBy = [order(sort.expression), order(id.expression)];
  let found: Row[] = [];
  for (const keyset of keysets) {
    const missing = request.limit + 1 - found.length;
    if (missing <= 0) break;
    found = found.concat(await options.fetch({ keys, keyset, orderBy, limit: missing }));
  }
  return found;
}

function cut<Row>(found: Row[], limit: number): { rows: Row[]; hasMore: boolean } {
  return { rows: found.slice(0, limit), hasMore: found.length > limit };
}

function emptyPage(request: CursorBinding, mode: PageMode, boundary: CursorBoundary | undefined) {
  if (!boundary) return { items: [], nextCursor: null, prevCursor: null };
  // The rows after (or before) the boundary are gone: keep a way back that includes the boundary row.
  const back = encodeCursor(request, {
    ...boundary,
    mode: mode === 'after' ? 'before' : 'after',
    inclusive: true,
  });
  return mode === 'after'
    ? { items: [], nextCursor: null, prevCursor: back }
    : { items: [], nextCursor: back, prevCursor: null };
}

function pageResult<Row extends KeysetKeys>(
  request: CursorBinding,
  rows: Row[],
  { mode, boundary }: PagePosition,
  hasMore: boolean,
): ListPage<Omit<Row, keyof KeysetKeys>> {
  const cursor = (next: CursorBoundary) => encodeCursor(request, next);
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return emptyPage(request, mode, boundary);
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
  const items = rows.map(withoutKeys);
  // Reading forward, a cursor page has rows before it; reading back, rows after it.
  switch (mode) {
    case 'after':
      return { items, nextCursor: hasMore ? after : null, prevCursor: boundary ? before : null };
    case 'before':
      return { items, nextCursor: after, prevCursor: hasMore ? before : null };
    case 'last':
      return { items, nextCursor: null, prevCursor: hasMore ? before : null };
  }
}

function withoutKeys<Row extends KeysetKeys>(row: Row): Omit<Row, keyof KeysetKeys> {
  const copy: Partial<Row> = { ...row };
  delete copy.cursorSortKey;
  delete copy.cursorIdKey;
  return copy as Omit<Row, keyof KeysetKeys>;
}

// The conditions, read in the order of the query, that give the rows strictly beyond
// the boundary. One condition unless the sort is nullable and the rows beyond the
// boundary hold both values and NULLs (the largest value): then the values come
// first when reading ascending, the NULLs first when reading descending.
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
    // A NULL boundary (the largest value): the NULLs after it, then descending every value.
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
