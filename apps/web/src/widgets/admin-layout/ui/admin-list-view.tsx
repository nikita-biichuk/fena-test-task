import type { ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { hasFieldErrors, isRateLimited, rateLimitedMessage } from '@/shared/api';
import { listFrameState } from '@/shared/lib/list-frame-state';
import type { PagingParams } from '@/shared/lib/use-list-params';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { PagedRows } from '@/shared/ui/paged-rows';
import { StaleCursorNotice } from '@/shared/ui/stale-cursor-notice';
import {
  LoadingRegion,
  PagerSkeleton,
  TableSkeleton,
  type SkeletonColumn,
} from '@/shared/ui/skeleton-shapes';

interface AdminListViewProps<Item> {
  query: UseQueryResult<ListPage<Item>>;
  noun: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyHint: string;
  filtered: boolean;
  paging: PagingParams;
  /** The columns of the table the rows go into: the loading state prints their titles. */
  columns: readonly SkeletonColumn[];
  /** The table turns into cards below `sm`, and so does its loading state. */
  stackOnPhone?: boolean;
  /** The list's ID filters; a link edited by hand can leave one that is not a UUID. */
  idFilters?: readonly string[];
  children: (items: Item[]) => ReactNode;
}

function EmptyList({
  icon: Icon,
  title,
  hint,
  noun,
  filtered,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  noun: string;
  filtered: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl bg-muted p-6 sm:p-8">
      <Icon className="size-8 text-muted-foreground" aria-hidden="true" />
      <p className="text-lg font-medium">{filtered ? `No ${noun} match these filters` : title}</p>
      <p className="text-muted-foreground">
        {filtered ? 'Loosen or clear the filters to see more.' : hint}
      </p>
    </div>
  );
}

/** Admin list table with cursor paging and a page size; a hand edited cursor shows a way back to the first page. */
export function AdminListView<Item>({
  query,
  noun,
  icon: Icon,
  emptyTitle,
  emptyHint,
  filtered,
  paging,
  columns,
  stackOnPhone = false,
  idFilters = [],
  children,
}: AdminListViewProps<Item>) {
  const data = query.data;
  const { hasRows, hasWayOn, invalidCursor } = listFrameState(query);

  if (query.isPending) {
    return (
      <LoadingRegion label={`Loading ${noun}`} className="flex flex-col gap-4">
        <TableSkeleton columns={columns} rows={paging.limit} stackOnPhone={stackOnPhone} />
        <PagerSkeleton />
      </LoadingRegion>
    );
  }

  if (invalidCursor) {
    return <StaleCursorNotice noun={`the ${noun}`} onFirstPage={() => paging.setCursor(null)} />;
  }

  // The server refuses a malformed ID, and no record has one: the list is empty, and a retry cannot help.
  if (query.isError && hasFieldErrors(query.error, idFilters)) {
    return <EmptyList icon={Icon} title={emptyTitle} hint={emptyHint} noun={noun} filtered />;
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
      <EmptyList icon={Icon} title={emptyTitle} hint={emptyHint} noun={noun} filtered={filtered} />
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
      <PagedRows page={data} paging={paging} noun={noun} hasRows={hasRows}>
        {children(data.items)}
      </PagedRows>
    </div>
  );
}
