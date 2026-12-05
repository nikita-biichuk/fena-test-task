import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { OlderNewer } from '@/shared/ui/older-newer';
import { Skeleton } from '@/shared/ui/skeleton';

interface CustomerListPageProps<D extends { hasMore: boolean }> {
  /** The browser tab title, without the shop name. */
  documentTitle: string;
  heading: string;
  description: string;
  query: UseQueryResult<D>;
  page: number;
  onPage: (page: number) => void;
  /** What the rows are, plural, for the paging buttons: "orders". */
  noun: string;
  /** How the loading state reads out, such as "Loading your orders". */
  loadingLabel: string;
  skeletonCount: number;
  /** The height class of one loading row. */
  skeletonClassName: string;
  /** The sentence of the error alert, such as "We could not load your orders.". */
  errorText: string;
  isEmpty: (data: D) => boolean;
  empty: { icon: LucideIcon; title: string; hint: string; action: ReactNode };
  /** Names the list for assistive tech. */
  listLabel?: string;
  /** The `<li>` rows of a page that has some. */
  children: (data: D) => ReactNode;
}

/**
 * The page shell of the three "My ..." lists (orders, payments, refunds): the header, a loading
 * skeleton, an error with a retry, an empty state with a way on, the rows and Older/Newer paging.
 */
export function CustomerListPage<D extends { hasMore: boolean }>({
  documentTitle,
  heading,
  description,
  query,
  page,
  onPage,
  noun,
  loadingLabel,
  skeletonCount,
  skeletonClassName,
  errorText,
  isEmpty,
  empty: { icon: EmptyIcon, title, hint, action },
  listLabel,
  children,
}: CustomerListPageProps<D>) {
  const data = query.data;
  const hasRows = data !== undefined && !isEmpty(data);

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

      {query.isError ? <LoadErrorAlert text={errorText} onRetry={query.refetch} /> : null}

      {data && !hasRows ? (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <EmptyIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">{title}</p>
            <p className="text-muted-foreground">{hint}</p>
          </div>
          {action}
        </div>
      ) : null}

      {data && hasRows ? (
        <>
          <ul aria-label={listLabel} className="flex flex-col gap-3">
            {children(data)}
          </ul>
          <OlderNewer page={page} hasMore={data.hasMore} onPage={onPage} noun={noun} />
        </>
      ) : null}
    </div>
  );
}
