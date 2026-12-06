import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { listFrameState } from '@/shared/lib/list-frame-state';
import { Button } from '@/shared/ui/button';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { EmptyPageNotice } from '@/shared/ui/empty-page-notice';
import { Pagination } from '@/shared/ui/pagination';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';
import { ListRowSkeleton } from './list-row-skeleton';

interface AccountListFrameProps<Item> {
  documentTitle: string;
  heading: string;
  description: string;
  query: UseQueryResult<ListPage<Item>>;
  limit: number;
  onCursor: (cursor: string | null) => void;
  onLimit: (limit: number) => void;
  noun: string;
  loadingLabel: string;
  skeletonCount: number;
  errorText: string;
  empty: { icon: LucideIcon; title: string; hint: string; action: ReactNode };
  listLabel?: string;
  children: (items: Item[]) => ReactNode;
}

/** The frame of the three "My ..." lists; the page keeps the cursor and page size in the URL. */
export function AccountListFrame<Item>({
  documentTitle,
  heading,
  description,
  query,
  limit,
  onCursor,
  onLimit,
  noun,
  loadingLabel,
  skeletonCount,
  errorText,
  empty: { icon: EmptyIcon, title, hint, action },
  listLabel,
  children,
}: AccountListFrameProps<Item>) {
  const data = query.data;
  const { hasRows, hasWayOn, invalidCursor } = listFrameState(
    data,
    query.isError ? query.error : null,
  );

  return (
    <div className="flex flex-col gap-6">
      <title>{`${documentTitle} · Fena Test Task`}</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{heading}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      </header>

      {query.isPending ? (
        <LoadingRegion label={loadingLabel} className="flex flex-col gap-3">
          {Array.from({ length: skeletonCount }, (_, index) => (
            <ListRowSkeleton key={index} />
          ))}
        </LoadingRegion>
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
          <Pagination
            noun={noun}
            count={data.items.length}
            limit={limit}
            nextCursor={data.nextCursor}
            prevCursor={data.prevCursor}
            onCursor={onCursor}
            onLimit={onLimit}
          />
        </>
      ) : null}
    </div>
  );
}
