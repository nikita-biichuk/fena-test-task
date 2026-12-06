import type { ListPage } from '@fena-test-task/shared';
import type { PagingParams } from '@/shared/lib/use-list-params';
import { Pagination } from '@/shared/ui/pagination';

/** `Pagination` for a page of a list and the paging state of its URL. */
export function ListPagination({
  noun,
  page,
  paging,
}: {
  noun: string;
  page: ListPage<unknown>;
  paging: PagingParams;
}) {
  return (
    <Pagination
      noun={noun}
      count={page.items.length}
      limit={paging.limit}
      nextCursor={page.nextCursor}
      prevCursor={page.prevCursor}
      onCursor={paging.setCursor}
      onLimit={paging.setLimit}
    />
  );
}
