import type { ListPage } from '@fena-test-task/shared';
import { isApiError } from '@/shared/api';

/** What a paged list frame shows, worked out the same way for every list. */
export function listFrameState(page: ListPage<unknown> | undefined, error: unknown) {
  return {
    hasRows: page !== undefined && page.items.length > 0,
    // An empty page that still has a cursor to either side is not an empty list: rows left it
    // while the reader was beside it.
    hasWayOn: page !== undefined && (page.prevCursor !== null || page.nextCursor !== null),
    invalidCursor: isApiError(error, 'INVALID_CURSOR'),
  };
}
