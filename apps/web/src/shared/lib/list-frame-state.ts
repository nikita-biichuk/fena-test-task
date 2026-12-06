import type { ListPage } from '@fena-test-task/shared';
import { isApiError } from '@/shared/api';

interface ListQueryState {
  data: ListPage<unknown> | undefined;
  isError: boolean;
  error: unknown;
}

/** What a paged list frame shows, worked out the same way for every list. */
export function listFrameState({ data, isError, error }: ListQueryState) {
  return {
    hasRows: data !== undefined && data.items.length > 0,
    // An empty page that still has a cursor to either side is not an empty list: rows left it
    // while the reader was beside it.
    hasWayOn: data !== undefined && (data.prevCursor !== null || data.nextCursor !== null),
    invalidCursor: isError && isApiError(error, 'INVALID_CURSOR'),
  };
}
