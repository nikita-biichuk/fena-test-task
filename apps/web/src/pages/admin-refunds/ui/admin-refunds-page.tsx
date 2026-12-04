import { ChevronLeftIcon, ChevronRightIcon, TriangleAlertIcon, Undo2Icon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  ADMIN_FILTER_LABELS,
  ADMIN_REFUND_FILTERS,
  refundQueries,
  type AdminRefundFilter,
} from '@/entities/refund';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { RefundsTable } from './refunds-table';

const PAGE_SIZE = 20;

const isFilter = (value: string | null): value is AdminRefundFilter =>
  value !== null && (ADMIN_REFUND_FILTERS as readonly string[]).includes(value);

/**
 * `/admin/refunds`: the queue of refund requests. Open ones (everything not final) come oldest
 * first, so the longest waiting is on top. Each row shows the order, the customer, the amount and
 * the age, and offers the actions its status allows. The filter and the page are in the URL.
 */
export function AdminRefundsPage() {
  const [params, setParams] = useSearchParams();
  const filter = isFilter(params.get('status'))
    ? (params.get('status') as AdminRefundFilter)
    : 'open';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const refunds = useQuery(refundQueries.admin({ status: filter, page, pageSize: PAGE_SIZE }));
  const data = refunds.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  function select(next: AdminRefundFilter) {
    setParams(next === 'open' ? {} : { status: next });
  }
  function go(nextPage: number) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (nextPage <= 1) next.delete('page');
        else next.set('page', String(nextPage));
        return next;
      },
      { replace: true },
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <title>Refunds · Fena admin</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Refunds</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Approve or reject requests, then simulate the provider&apos;s answer. The worker finishes
          the refund, and a failed attempt can be retried with the same buttons.
        </p>
      </header>

      <div
        role="group"
        aria-label="Filter refunds by status"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {ADMIN_REFUND_FILTERS.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={value === filter ? 'default' : 'outline'}
            aria-pressed={value === filter}
            onClick={() => select(value)}
          >
            {ADMIN_FILTER_LABELS[value]}
          </Button>
        ))}
      </div>

      {refunds.isPending ? (
        <div aria-busy="true" aria-label="Loading refunds" className="flex flex-col gap-2">
          <Skeleton className="h-12 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
          <Skeleton className="h-16 rounded-lg" />
        </div>
      ) : null}

      {refunds.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load the refunds.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refunds.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {data && data.total === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-xl bg-muted p-6 sm:p-8">
          <Undo2Icon className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-lg font-medium">
            {filter === 'open' ? 'Nothing waiting' : 'No refunds match this filter'}
          </p>
          <p className="text-muted-foreground">
            {filter === 'open'
              ? 'There are no open refund requests. New ones appear here.'
              : 'Try another filter.'}
          </p>
        </div>
      ) : null}

      {data && data.total > 0 ? (
        <>
          {data.refunds.length > 0 ? (
            <RefundsTable refunds={data.refunds} />
          ) : (
            <p className="rounded-xl bg-muted p-6 text-muted-foreground">
              There are no refunds on this page. Use Previous to go back to the last page.
            </p>
          )}
          <nav
            aria-label="Pages of refunds"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            <p role="status" className="text-sm text-muted-foreground">
              {data.total} {data.total === 1 ? 'refund' : 'refunds'} · page {data.page} of {pages}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => go(Math.min(page - 1, pages))}
              >
                <ChevronLeftIcon aria-hidden="true" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pages}
                onClick={() => go(page + 1)}
              >
                Next
                <ChevronRightIcon aria-hidden="true" />
              </Button>
            </div>
          </nav>
        </>
      ) : null}
    </div>
  );
}
