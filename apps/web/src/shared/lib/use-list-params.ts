import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { LIST_DEFAULT_LIMIT, type SortDirection } from '@fena-test-task/shared';

const CURSOR_PARAM = 'cursor';

/**
 * Every call adds a history entry, which is what makes the browser's Back button a way to Previous.
 */
export function useCursorParam() {
  const [params, setParams] = useSearchParams();
  const cursor = params.get(CURSOR_PARAM) || undefined;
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
  return { cursor, setCursor };
}

interface ListParamsOptions<Sort extends string, Filter extends string> {
  sorts: readonly Sort[];
  defaultSort: Sort;
  defaultDir: SortDirection;
  /** Text columns start ascending when first chosen; the others start descending. */
  ascendingFirst?: readonly Sort[];
  filters: readonly Filter[];
  limit?: number;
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

/**
 * Anything that changes a filter or the sort goes back to the first page, because a cursor only
 * fits the sort and filters it was made for. Defaults are left out of the URL.
 */
export function useListParams<Sort extends string, Filter extends string>(
  options: ListParamsOptions<Sort, Filter>,
) {
  const {
    sorts,
    defaultSort,
    defaultDir,
    ascendingFirst,
    filters,
    limit = LIST_DEFAULT_LIMIT,
  } = options;
  const [params, setParams] = useSearchParams();
  const { cursor, setCursor } = useCursorParam();

  const rawSort = params.get('sort');
  const sort = sorts.find((candidate) => candidate === rawSort) ?? defaultSort;
  const rawDir = params.get('dir');
  const dir: SortDirection = rawDir === 'asc' || rawDir === 'desc' ? rawDir : defaultDir;
  const values = useMemo(() => readFilters(params, filters), [filters, params]);

  const query = useMemo(
    () =>
      ({ ...(cursor ? { cursor } : {}), limit, sort, dir, ...values }) as ListQuery<Sort, Filter>,
    [cursor, limit, sort, dir, values],
  );

  /** Changes the URL as a new history entry and goes back to the first page. */
  const changeAndRestart = useCallback(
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
      changeAndRestart((next) => {
        if (target === defaultSort) next.delete('sort');
        else next.set('sort', target);
        if (target === defaultSort && nextDir === defaultDir) next.delete('dir');
        else next.set('dir', nextDir);
      });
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
    sort,
    dir,
    hasFilters: Object.keys(values).length > 0,
    setFilter,
    setCursor,
    toggleSort,
    clearFilters,
  };
}
