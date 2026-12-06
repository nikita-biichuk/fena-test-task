import type { ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { isRateLimited, rateLimitedMessage } from '@/shared/api';
import { listFrameState } from '@/shared/lib/list-frame-state';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { Pagination } from '@/shared/ui/pagination';
import { LoadingRegion, TableSkeleton } from '@/shared/ui/skeleton-shapes';

interface AdminListViewProps<Item> {
  query: UseQueryResult<ListPage<Item>>;
  noun: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyHint: string;
  filtered: boolean;
  limit: number;
  onCursor: (cursor: string | null) => void;
  onLimit: (limit: number) => void;
  children: (items: Item[]) => ReactNode;
}

/** Admin list table with cursor paging and a page size; a hand edited cursor shows a way back to the first page. */
export function AdminListView<Item>({
  query,
  noun,
  icon: Icon,
  emptyTitle,
  emptyHint,
  filtered,
  limit,
  onCursor,
  onLimit,
  children,
}: AdminListViewProps<Item>) {
  const data = query.data;
  const { hasRows, hasWayOn, invalidCursor } = listFrameState(
    data,
    query.isError ? query.error : null,
  );

  if (query.isPending) {
    return (
      <LoadingRegion label={`Loading ${noun}`}>
        <TableSkeleton />
      </LoadingRegion>
    );
  }

  if (invalidCursor) {
    return (
      <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
        This page of the {noun} is no longer available.
        <Button type="button" variant="outline" size="sm" onClick={() => onCursor(null)}>
          Back to the first page
        </Button>
      </ErrorAlert>
    );
  }

  if (query.isError && !data) {
    return (
      <LoadErrorAlert
        text={`We could not load the ${noun}.`}
        error={query.error}
        onRetry={query.refetch}
      />
    );
  }

  if (!data) return null;

  // No way to either side means the list is empty; an empty page with a cursor is not (see below).
  if (!hasRows && !hasWayOn) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-xl bg-muted p-6 sm:p-8">
        <Icon className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="text-lg font-medium">
          {filtered ? `No ${noun} match these filters` : emptyTitle}
        </p>
        <p className="text-muted-foreground">
          {filtered ? 'Loosen or clear the filters to see more.' : emptyHint}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={query.isPlaceholderData}>
      {query.isError ? (
        <ErrorAlert descriptionClassName="flex flex-wrap items-center gap-3">
          {isRateLimited(query.error)
            ? rateLimitedMessage(query.error)
            : `The ${noun} could not be refreshed. This is the last list we loaded.`}
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </ErrorAlert>
      ) : null}
      {hasRows ? children(data.items) : <EmptyPageNotice onFirstPage={() => onCursor(null)} />}
      <Pagination
        noun={noun}
        count={data.items.length}
        limit={limit}
        nextCursor={data.nextCursor}
        prevCursor={data.prevCursor}
        onCursor={onCursor}
        onLimit={onLimit}
      />
    </div>
  );
}
