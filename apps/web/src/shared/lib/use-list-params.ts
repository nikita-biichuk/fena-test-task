import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { LIST_DEFAULT_LIMIT, type SortDirection } from '@fena-test-task/shared';
import { PAGE_SIZES } from '@/shared/config';

const CURSOR_PARAM = 'cursor';
const LIMIT_PARAM = 'limit';

// A hand written size the select does not offer reads as the default rather than as an error.
function readLimit(params: URLSearchParams): number {
  const raw = Number(params.get(LIMIT_PARAM));
  return PAGE_SIZES.find((size) => size === raw) ?? LIST_DEFAULT_LIMIT;
}

/** Cursor and page size URL state; each change adds a history entry, so Back works as Previous. */
export function usePagingParams() {
  const [params, setParams] = useSearchParams();
  const cursor = params.get(CURSOR_PARAM) || undefined;
  const limit = readLimit(params);
  const setCursor = useCallback(
    (next: string | null) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next) updated.set(CURSOR_PARAM, next);
          else updated.delete(CURSOR_PARAM);
          return updated;
        },
        { replace: false },
      ),
    [setParams],
  );
  // A new size starts at the first page: the page the cursor pointed at no longer begins where it did.
  const setLimit = useCallback(
    (next: number) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next === LIST_DEFAULT_LIMIT) updated.delete(LIMIT_PARAM);
          else updated.set(LIMIT_PARAM, String(next));
          updated.delete(CURSOR_PARAM);
          return updated;
        },
        { replace: false },
      ),
    [setParams],
  );
  return { cursor, limit, setCursor, setLimit };
}

interface ListParamsOptions<Sort extends string, Filter extends string> {
  sorts: readonly Sort[];
  defaultSort: Sort;
  defaultDir: SortDirection;
  /** Text columns start ascending when first chosen; the others start descending. */
  ascendingFirst?: readonly Sort[];
  filters: readonly Filter[];
}

type ListQuery<Sort extends string, Filter extends string> = {
  cursor?: string;
  limit: number;
  sort: Sort;
  dir: SortDirection;
} & Partial<Record<Filter, string>>;

export type ListSearch = Record<string, string | number | undefined>;

export function listSearchString(query: ListSearch): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  return search.toString();
}

export function listPath(path: string, query: ListSearch): string {
  const search = listSearchString(query);
  return search ? `${path}?${search}` : path;
}

/** Which page of a list to read. */
export interface PageRequest {
  cursor?: string | undefined;
  limit?: number | undefined;
}

/** The query members of a page; the default size is left out, since the server's default is the same. */
export function pageSearch(page: PageRequest): ListSearch {
  return { cursor: page.cursor, limit: page.limit === LIST_DEFAULT_LIMIT ? undefined : page.limit };
}

/** The members of a query key for one page: the default size is `'default'` however it was asked for. */
export function pageKey(page: PageRequest): readonly [string, number | string] {
  const { cursor, limit } = page;
  return [
    cursor ?? 'first',
    limit === undefined || limit === LIST_DEFAULT_LIMIT ? 'default' : limit,
  ];
}

/** The direction a column gets when it is clicked: the opposite of its own, or its first choice. */
function nextDirection<Sort extends string>(
  target: Sort,
  current: { sort: Sort; dir: SortDirection },
  ascendingFirst: readonly Sort[] | undefined,
): SortDirection {
  if (target === current.sort) return current.dir === 'asc' ? 'desc' : 'asc';
  return ascendingFirst?.includes(target) ? 'asc' : 'desc';
}

function readFilters<Filter extends string>(params: URLSearchParams, filters: readonly Filter[]) {
  const found: Partial<Record<Filter, string>> = {};
  for (const name of filters) {
    const value = params.get(name);
    if (value) found[name] = value;
  }
  return found;
}

function readSort<Sort extends string>(
  params: URLSearchParams,
  options: Pick<ListParamsOptions<Sort, string>, 'sorts' | 'defaultSort' | 'defaultDir'>,
): { sort: Sort; dir: SortDirection } {
  const rawSort = params.get('sort');
  const rawDir = params.get('dir');
  return {
    sort: options.sorts.find((candidate) => candidate === rawSort) ?? options.defaultSort,
    dir: rawDir === 'asc' || rawDir === 'desc' ? rawDir : options.defaultDir,
  };
}

/** Writes the sort into the URL, leaving out what is the default. */
function writeSort<Sort extends string>(
  next: URLSearchParams,
  target: Sort,
  dir: SortDirection,
  defaults: { defaultSort: Sort; defaultDir: SortDirection },
): void {
  if (target === defaults.defaultSort) next.delete('sort');
  else next.set('sort', target);
  if (target === defaults.defaultSort && dir === defaults.defaultDir) next.delete('dir');
  else next.set('dir', dir);
}

/** Changes the URL as a new history entry and goes back to the first page. */
function useChangeAndRestart() {
  const [, setParams] = useSearchParams();
  return useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          mutate(next);
          next.delete(CURSOR_PARAM);
          return next;
        },
        { replace: false },
      );
    },
    [setParams],
  );
}

/** List URL state; changing a filter or sort resets the cursor. */
export function useListParams<Sort extends string, Filter extends string>(
  options: ListParamsOptions<Sort, Filter>,
) {
  const { sorts, defaultSort, defaultDir, ascendingFirst, filters } = options;
  const [params] = useSearchParams();
  const { cursor, limit, setCursor, setLimit } = usePagingParams();
  const changeAndRestart = useChangeAndRestart();

  const { sort, dir } = readSort(params, options);
  const values = useMemo(() => readFilters(params, filters), [filters, params]);

  const query = useMemo(
    () =>
      ({ ...(cursor ? { cursor } : {}), limit, sort, dir, ...values }) as ListQuery<Sort, Filter>,
    [cursor, limit, sort, dir, values],
  );

  const setFilter = useCallback(
    (name: Filter, value: string | undefined) =>
      changeAndRestart((next) => {
        if (value) next.set(name, value);
        else next.delete(name);
      }),
    [changeAndRestart],
  );

  const toggleSort = useCallback(
    (column: string) => {
      const target = sorts.find((candidate) => candidate === column);
      if (!target) return;
      const nextDir = nextDirection(target, { sort, dir }, ascendingFirst);
      changeAndRestart((next) => writeSort(next, target, nextDir, { defaultSort, defaultDir }));
    },
    [ascendingFirst, changeAndRestart, defaultDir, defaultSort, dir, sort, sorts],
  );

  const clearFilters = useCallback(
    () =>
      changeAndRestart((next) => {
        for (const name of filters) next.delete(name);
      }),
    [changeAndRestart, filters],
  );

  return {
    query,
    values,
    cursor,
    limit,
    sort,
    dir,
    hasFilters: Object.keys(values).length > 0,
    setFilter,
    setCursor,
    setLimit,
    toggleSort,
    clearFilters,
  };
}
