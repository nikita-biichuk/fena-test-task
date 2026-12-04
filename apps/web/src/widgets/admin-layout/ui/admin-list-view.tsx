import type { ReactNode } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';

interface Paged {
  page: number;
  pageSize: number;
  total: number;
}

interface AdminListViewProps<D extends Paged> {
  query: UseQueryResult<D>;
  /** The plural of what is listed, such as "orders". */
  noun: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyHint: string;
  /** True when a filter is set: an empty answer then says to loosen the filters. */
  filtered: boolean;
  onPage: (page: number) => void;
  /** Renders the rows of a page. Called only when the page has data. */
  children: (data: D) => ReactNode;
}

/**
 * The frame every admin list shares: a loading skeleton, an error with a retry, an empty state that
 * says what to do, and below the rows the page count with Previous and Next. The server pages, so a
 * page number past the end shows a way back instead of a blank table.
 */
export function AdminListView<D extends Paged>({
  query,
  noun,
  icon: Icon,
  emptyTitle,
  emptyHint,
  filtered,
  onPage,
  children,
}: AdminListViewProps<D>) {
  const data = query.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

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

  if (query.isError && !data) {
    return (
      <Alert variant="destructive">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          We could not load the {noun}.
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!data) return null;

  if (data.total === 0) {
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
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            The {noun} could not be refreshed. This is the last list we loaded.
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {children(data)}
      <nav
        aria-label={`Pages of ${noun}`}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p role="status" className="text-sm text-muted-foreground">
          {data.total} {data.total === 1 ? noun.replace(/s$/, '') : noun} · page {data.page} of{' '}
          {pages}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={data.page <= 1}
            onClick={() => onPage(Math.min(data.page - 1, pages))}
          >
            <ChevronLeftIcon aria-hidden="true" />
            Previous
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={data.page >= pages}
            onClick={() => onPage(data.page + 1)}
          >
            Next
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      </nav>
    </div>
  );
}
