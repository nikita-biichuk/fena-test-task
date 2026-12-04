import { z } from 'zod';

/** Largest page any admin list returns. */
export const ADMIN_MAX_PAGE_SIZE = 100;

/** Page size of an admin list when the request names none. */
export const ADMIN_DEFAULT_PAGE_SIZE = 20;

/** Which way an admin list is sorted. */
export const SORT_DIRECTIONS = ['asc', 'desc'] as const;

/** One sort direction. */
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** The query members every admin list shares: the page, its size and the sort direction. */
export const pagingQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_MAX_PAGE_SIZE)
    .default(ADMIN_DEFAULT_PAGE_SIZE),
  dir: z.enum(SORT_DIRECTIONS).default('desc'),
};

/** The page members every admin list answer carries. `total` counts every row the filters match. */
export const pageInfoShape = {
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
};

/** The page members of an admin list answer, from the query that asked for it and the number of rows the filters match. */
export function pageOf(
  query: { page: number; pageSize: number },
  total: number,
): { page: number; pageSize: number; total: number } {
  return { page: query.page, pageSize: query.pageSize, total };
}
