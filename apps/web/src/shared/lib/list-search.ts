import { LIST_DEFAULT_LIMIT } from '@fena-test-task/shared';
import { browserTimeZone } from './time';

export type ListSearch = Record<string, string | number | undefined>;

function listSearchString(query: ListSearch): string {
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

/**
 * A list query that carries day filters also names the browser's time zone, so the server reads
 * `from` and `to` as the days the admin sees on screen. Not part of the URL, only of the request.
 */
export function withTimeZone(query: ListSearch): ListSearch {
  return query['from'] || query['to'] ? { ...query, tz: browserTimeZone() } : query;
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
