import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ADMIN_DEFAULT_PAGE_SIZE, type SortDirection } from '@fena-test-task/shared';

interface ListParamsOptions<Sort extends string, Filter extends string> {
  /** The sort columns the server knows. */
  sorts: readonly Sort[];
  defaultSort: Sort;
  defaultDir: SortDirection;
  /** Sorts that start ascending when first chosen (text columns); the others start descending. */
  ascendingFirst?: readonly Sort[];
  /** The filter names kept in the URL, each a plain string value. */
  filters: readonly Filter[];
  pageSize?: number;
}

/** What a list page asks the server for. */
export type ListQuery<Sort extends string, Filter extends string> = {
  page: number;
  pageSize: number;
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

/**
 * The state of a server side list, kept in the URL so a filtered, sorted page can be shared and the
 * back button works: the page, the sort column and direction, and each filter. Anything that changes
 * a filter or the sort goes back to page 1. Defaults are left out of the URL.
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
    pageSize = ADMIN_DEFAULT_PAGE_SIZE,
  } = options;
  const [params, setParams] = useSearchParams();

  const rawSort = params.get('sort');
  const sort = sorts.find((candidate) => candidate === rawSort) ?? defaultSort;
  const rawDir = params.get('dir');
  const dir: SortDirection = rawDir === 'asc' || rawDir === 'desc' ? rawDir : defaultDir;
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const values = useMemo(() => {
    const found: Partial<Record<Filter, string>> = {};
    for (const name of filters) {
      const value = params.get(name);
      if (value) found[name] = value;
    }
    return found;
  }, [filters, params]);

  const query = useMemo(
    () => ({ page, pageSize, sort, dir, ...values }) as ListQuery<Sort, Filter>,
    [page, pageSize, sort, dir, values],
  );

  const change = useCallback(
    (mutate: (next: URLSearchParams) => void, resetPage: boolean) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          mutate(next);
          if (resetPage) next.delete('page');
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

  const setPage = useCallback(
    (nextPage: number) =>
      change((next) => {
        if (nextPage <= 1) next.delete('page');
        else next.set('page', String(nextPage));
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
    page,
    sort,
    dir,
    hasFilters: Object.keys(values).length > 0,
    setFilter,
    setPage,
    toggleSort,
    clearFilters,
  };
}
