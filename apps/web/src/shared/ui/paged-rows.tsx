import type { ReactNode } from 'react';
import type { ListPage } from '@fena-test-task/shared';
import type { PagingParams } from '@/shared/lib/use-list-params';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { ListPagination } from '@/shared/ui/list-pagination';

interface PagedRowsProps {
  page: ListPage<unknown>;
  paging: PagingParams;
  noun: string;
  hasRows: boolean;
  children: ReactNode;
}

/** The rows of a page and its pager; a page whose rows are gone says so instead of looking empty. */
export function PagedRows({ page, paging, noun, hasRows, children }: PagedRowsProps) {
  return (
    <>
      {hasRows ? children : <EmptyPageNotice onFirstPage={() => paging.setCursor(null)} />}
      <ListPagination noun={noun} page={page} paging={paging} />
    </>
  );
}
