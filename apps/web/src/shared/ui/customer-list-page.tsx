import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { isApiError } from '@/shared/api';
import { Button } from '@/shared/ui/button';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { CursorPager } from '@/shared/ui/cursor-pager';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { Skeleton } from '@/shared/ui/skeleton';

interface CustomerListPageProps<Item> {
  /** The browser tab title, without the shop name. */
  documentTitle: string;
  heading: string;
  description: string;
  query: UseQueryResult<ListPage<Item>>;
  /** Shows the page with this cursor, or the first page for `null`. */
  onCursor: (cursor: string | null) => void;
  /** What the rows are, plural, for the paging buttons: "orders". */
  noun: string;
  /** How the loading state reads out, such as "Loading your orders". */
  loadingLabel: string;
  skeletonCount: number;
  /** The height class of one loading row. */
  skeletonClassName: string;
  /** The sentence of the error alert, such as "We could not load your orders.". */
  errorText: string;
  empty: { icon: LucideIcon; title: string; hint: string; action: ReactNode };
  /** Names the list for assistive tech. */
  listLabel?: string;
  /** The `<li>` rows of a page that has some. */
  children: (items: Item[]) => ReactNode;
}

/**
 * The page shell of the three "My ..." lists (orders, payments, refunds): the header, a loading
 * skeleton, an error with a retry, an empty state with a way on, the rows and Previous and Next
 * (by cursor, kept in the URL by the page).
 */
export function CustomerListPage<Item>({
  documentTitle,
  heading,
  description,
  query,
  onCursor,
  noun,
  loadingLabel,
  skeletonCount,
  skeletonClassName,
  errorText,
  empty: { icon: EmptyIcon, title, hint, action },
  listLabel,
  children,
}: CustomerListPageProps<Item>) {
  const data = query.data;
  const hasRows = data !== undefined && data.items.length > 0;
  // An empty page that still has a cursor to either side is not an empty list: rows left it while the reader was beside it.
  const hasWayOn = data !== undefined && (data.prevCursor !== null || data.nextCursor !== null);
  const invalidCursor = query.isError && isApiError(query.error, 'INVALID_CURSOR');

  return (
    <div className="flex flex-col gap-6">
      <title>{`${documentTitle} · Fena Test Task`}</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{heading}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      </header>

      {query.isPending ? (
        <div aria-busy="true" aria-label={loadingLabel} className="flex flex-col gap-3">
          {Array.from({ length: skeletonCount }, (_, index) => (
            <Skeleton key={index} className={skeletonClassName} />
          ))}
        </div>
      ) : null}

      {invalidCursor ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-4">
          <p>This page of your {noun} is no longer available.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => onCursor(null)}>
            Back to the first page
          </Button>
        </div>
      ) : query.isError ? (
        <LoadErrorAlert text={errorText} error={query.error} onRetry={query.refetch} />
      ) : null}

      {data && !hasRows && !hasWayOn ? (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <EmptyIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">{title}</p>
            <p className="text-muted-foreground">{hint}</p>
          </div>
          {action}
        </div>
      ) : null}

      {data && (hasRows || hasWayOn) ? (
        <>
          {hasRows ? (
            <ul aria-label={listLabel} className="flex flex-col gap-3">
              {children(data.items)}
            </ul>
          ) : (
            <EmptyPageNotice onFirstPage={() => onCursor(null)} />
          )}
          <CursorPager
            nextCursor={data.nextCursor}
            prevCursor={data.prevCursor}
            onCursor={onCursor}
            noun={noun}
          />
        </>
      ) : null}
    </div>
  );
}
