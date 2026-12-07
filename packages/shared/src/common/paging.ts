import { z } from 'zod';

/** Largest page any list returns (`limit`). */
export const LIST_MAX_LIMIT = 100;

/** Page size of a list when the request names none. */
export const LIST_DEFAULT_LIMIT = 20;

/** Longest cursor a request may carry. Real cursors are far shorter; this only bounds abuse. */
export const CURSOR_MAX_LENGTH = 1024;

/** The `cursor` value that asks for the last page of a list, in the sort, direction and filters of the same request. */
export const LAST_PAGE_CURSOR = 'last';

/** Longest search text a list takes. */
export const SEARCH_MAX_LENGTH = 100;

/** A search box value: trimmed, and an empty one means no search. */
export const searchText = z
  .string()
  .trim()
  .max(SEARCH_MAX_LENGTH)
  .transform((value) => (value === '' ? undefined : value))
  .optional();

/** Which way a list is sorted. */
export const SORT_DIRECTIONS = ['asc', 'desc'] as const;

/** One sort direction. */
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** The query members every list shares: the opaque `cursor` and `limit`; no cursor is page one. */
export const cursorQueryShape = {
  cursor: z
    .string()
    .max(CURSOR_MAX_LENGTH)
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  limit: z.coerce.number().int().min(1).max(LIST_MAX_LIMIT).default(LIST_DEFAULT_LIMIT),
};

/** The query members of a list with a sort column: the cursor members and the sort direction. */
export const pagingQueryShape = {
  ...cursorQueryShape,
  dir: z.enum(SORT_DIRECTIONS).default('desc'),
};

/** The members of every list answer beside `items`: next and previous cursors, `null` at an end. */
export const cursorPageShape = {
  nextCursor: z.string().nullable(),
  prevCursor: z.string().nullable(),
};

/** Schema of a list answer: `{ items, nextCursor, prevCursor }`. No page numbers and no totals. */
export function listPageSchema<Item extends z.ZodType>(item: Item) {
  return z.object({ items: z.array(item), ...cursorPageShape });
}

/** A page of a list: its rows and the cursors to the pages around it (`null` at either end). */
export interface ListPage<Item> {
  items: Item[];
  nextCursor: string | null;
  prevCursor: string | null;
}
