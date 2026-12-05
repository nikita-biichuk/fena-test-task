import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { LIST_DEFAULT_LIMIT, type SortDirection } from '@fena-test-task/shared';

/** The name of the URL parameter that holds the cursor of the page on screen. */
export const CURSOR_PARAM = 'cursor';

/**
 * The cursor of the page on screen, kept in the URL (`?cursor=`), so Back, Forward and a reload
 * show the same page. No cursor is the first page. `setCursor(null)` goes back to the first page.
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
  /** The sort columns the server knows. */
  sorts: readonly Sort[];
  defaultSort: Sort;
  defaultDir: SortDirection;
  /** Sorts that start ascending when first chosen (text columns); the others start descending. */
  ascendingFirst?: readonly Sort[];
  /** The filter names kept in the URL, each a plain string value. */
  filters: readonly Filter[];
  limit?: number;
}

/** What a list page asks the server for. No `cursor` is the first page. */
export type ListQuery<Sort extends string, Filter extends string> = {
  cursor?: string;
  limit: number;
  sort: Sort;
  dir: SortDirection;
} & Partial<Record<Filter, string>>;

/** The values of a list request, before they become a query string. */
export type ListSearch = Record<string, string | number | undefined>;

/** The query string of a list request: only the values that are set. */
export function listSearchString(query: ListSearch): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') search.set(name, String(value));
  }
  return search.toString();
}

/** A list URL with its query string: `/orders`, or `/orders?cursor=...` when there is anything to send. */
export function listPath(path: string, query: ListSearch): string {
  const search = listSearchString(query);
  return search ? `${path}?${search}` : path;
}

/**
 * The state of a server side list, kept in the URL so a filtered, sorted page can be shared and the
 * back button works: the cursor of the page, the sort column and direction, and each filter.
 * Anything that changes a filter or the sort goes back to the first page (the cursor is dropped,
 * because a cursor only fits the sort and filters it was made for). Defaults are left out of the URL.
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

  const rawSort = params.get('sort');
  const sort = sorts.find((candidate) => candidate === rawSort) ?? defaultSort;
  const rawDir = params.get('dir');
  const dir: SortDirection = rawDir === 'asc' || rawDir === 'desc' ? rawDir : defaultDir;
  const cursor = params.get(CURSOR_PARAM) || undefined;

  const values = useMemo(() => {
    const found: Partial<Record<Filter, string>> = {};
    for (const name of filters) {
      const value = params.get(name);
      if (value) found[name] = value;
    }
    return found;
  }, [filters, params]);

  const query = useMemo(
    () =>
      ({ ...(cursor ? { cursor } : {}), limit, sort, dir, ...values }) as ListQuery<Sort, Filter>,
    [cursor, limit, sort, dir, values],
  );

  const change = useCallback(
    (mutate: (next: URLSearchParams) => void, resetCursor: boolean) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          mutate(next);
          if (resetCursor) next.delete(CURSOR_PARAM);
          return next;
        },
        { replace: false },
      );
    },
    [setParams],
  );

  const setFilter = useCallback(
    (name: Filter, value: string | undefined) =>
      change((next) => {
        if (value) next.set(name, value);
        else next.delete(name);
      }, true),
    [change],
  );

  /** Shows the page with this cursor, or the first page for `null`. Sort and filters stay. */
  const setCursor = useCallback(
    (nextCursor: string | null) =>
      change((next) => {
        if (nextCursor) next.set(CURSOR_PARAM, nextCursor);
        else next.delete(CURSOR_PARAM);
      }, false),
    [change],
  );

  const toggleSort = useCallback(
    (column: string) => {
      const target = sorts.find((candidate) => candidate === column);
      if (!target) return;
      const nextDir: SortDirection =
        target === sort
          ? dir === 'asc'
            ? 'desc'
            : 'asc'
          : ascendingFirst?.includes(target)
            ? 'asc'
            : 'desc';
      change((next) => {
        if (target === defaultSort) next.delete('sort');
        else next.set('sort', target);
        if (target === defaultSort && nextDir === defaultDir) next.delete('dir');
        else next.set('dir', nextDir);
      }, true);
    },
    [ascendingFirst, change, defaultDir, defaultSort, dir, sort, sorts],
  );

  const clearFilters = useCallback(
    () =>
      change((next) => {
        for (const name of filters) next.delete(name);
      }, true),
    [change, filters],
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
