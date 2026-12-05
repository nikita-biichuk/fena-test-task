import type { ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { isApiError, isRateLimited, rateLimitedMessage } from '@/shared/api';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { CursorPager } from '@/shared/ui/cursor-pager';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { Skeleton } from '@/shared/ui/skeleton';

interface AdminListViewProps<Item> {
  query: UseQueryResult<ListPage<Item>>;
  noun: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyHint: string;
  filtered: boolean;
  onCursor: (cursor: string | null) => void;
  children: (items: Item[]) => ReactNode;
}

/**
 * There are no page numbers and no totals: the server pages by cursor. A cursor in the URL that no
 * longer fits (a hand edited link) shows a way back to the first page instead of a blank table.
 */
export function AdminListView<Item>({
  query,
  noun,
  icon: Icon,
  emptyTitle,
  emptyHint,
  filtered,
  onCursor,
  children,
}: AdminListViewProps<Item>) {
  const data = query.data;

  if (query.isPending) {
    return (
      <div aria-busy="true" aria-label={`Loading ${noun}`} className="flex flex-col gap-2">
        <Skeleton className="h-12 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
      </div>
    );
  }

  if (query.isError && isApiError(query.error, 'INVALID_CURSOR')) {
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

  // Empty with no way to either side: the list itself is empty. An empty page with a cursor is not
  // (see below).
  if (data.items.length === 0 && data.prevCursor === null && data.nextCursor === null) {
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
      {data.items.length > 0 ? (
        children(data.items)
      ) : (
        <EmptyPageNotice onFirstPage={() => onCursor(null)} />
      )}
      <CursorPager
        nextCursor={data.nextCursor}
        prevCursor={data.prevCursor}
        onCursor={onCursor}
        noun={noun}
        status={`${data.items.length} ${data.items.length === 1 ? noun.replace(/s$/, '') : noun} on this page`}
      />
    </div>
  );
}
