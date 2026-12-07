import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ListPage } from '@fena-test-task/shared';
import { listFrameState } from '@/shared/lib/list-frame-state';
import type { PagingParams } from '@/shared/lib/use-list-params';
import { EmptyState } from '@/shared/ui/empty-state';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { PagedRows } from '@/shared/ui/paged-rows';
import { StaleCursorNotice } from '@/shared/ui/stale-cursor-notice';
import { LoadingRegion, PagerSkeleton } from '@/shared/ui/skeleton-shapes';
import { ListRowSkeleton } from './list-row-skeleton';

interface AccountListFrameProps<Item> {
  documentTitle: string;
  heading: string;
  description: string;
  query: UseQueryResult<ListPage<Item>>;
  paging: PagingParams;
  noun: string;
  loadingLabel: string;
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
  paging,
  noun,
  loadingLabel,
  errorText,
  empty: { icon: emptyIcon, title, hint, action },
  listLabel,
  children,
}: AccountListFrameProps<Item>) {
  const data = query.data;
  const { hasRows, hasWayOn, invalidCursor } = listFrameState(query);

  return (
    <div className="flex flex-col gap-6">
      <title>{`${documentTitle} · Fena Test Task`}</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{heading}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      </header>

      {query.isPending ? (
        <LoadingRegion label={loadingLabel} className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            {Array.from({ length: paging.limit }, (_, index) => (
              <ListRowSkeleton key={index} />
            ))}
          </div>
          <PagerSkeleton />
        </LoadingRegion>
      ) : null}

      {invalidCursor ? (
        <StaleCursorNotice noun={`your ${noun}`} onFirstPage={() => paging.setCursor(null)} />
      ) : query.isError ? (
        <LoadErrorAlert text={errorText} error={query.error} onRetry={query.refetch} />
      ) : null}

      {data && !hasRows && !hasWayOn ? (
        <EmptyState icon={emptyIcon} title={title} hint={hint} action={action} />
      ) : null}

      {data && (hasRows || hasWayOn) ? (
        <PagedRows page={data} paging={paging} noun={noun} hasRows={hasRows}>
          <ul aria-label={listLabel} className="flex flex-col gap-3">
            {children(data.items)}
          </ul>
        </PagedRows>
      ) : null}
    </div>
  );
}
