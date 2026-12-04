import { useState } from 'react';
import { ChevronRightIcon, TriangleAlertIcon, Undo2Icon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { orderReference } from '@/entities/order';
import { RefundStatusBadge, refundQueries, type CustomerRefund } from '@/entities/refund';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { OlderNewer } from '@/shared/ui/older-newer';
import { Skeleton } from '@/shared/ui/skeleton';

/** One line under a refund request: what happened, or the reason it was rejected. */
function refundDetail(refund: CustomerRefund): string {
  switch (refund.status) {
    case 'requested':
      return `Requested ${formatDateTime(refund.requestedAt)}. We are reviewing it.`;
    case 'approved':
      return `Requested ${formatDateTime(refund.requestedAt)}. Approved, the refund is being prepared.`;
    case 'processing':
      return `Requested ${formatDateTime(refund.requestedAt)}. The money is on its way back.`;
    case 'refunded':
      return `Requested ${formatDateTime(refund.requestedAt)}. Refunded ${formatDateTime(refund.updatedAt)}.`;
    case 'rejected':
      return `Requested ${formatDateTime(refund.requestedAt)}. Rejected${
        refund.rejectionReason ? `: ${refund.rejectionReason}` : '.'
      }`;
  }
}

/**
 * `/account/refunds`: every refund request of the logged in customer, newest first, with its
 * order, amount and status. A rejected request shows the reason. A failed attempt is internal, so
 * the customer sees such a refund as still processing.
 */
export function MyRefundsPage() {
  const [page, setPage] = useState(1);
  const refunds = useQuery(refundQueries.list(page));
  const data = refunds.data;

  return (
    <div className="flex flex-col gap-6">
      <title>My refunds · Fena shop</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My refund requests</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Every refund you asked for, newest first. A refund is always the full amount of the order.
          Open an order to request one.
        </p>
      </header>

      {refunds.isPending ? (
        <div aria-busy="true" aria-label="Loading your refunds" className="flex flex-col gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : null}

      {refunds.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load your refund requests.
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

      {data && data.refunds.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <Undo2Icon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">No refund requests yet</p>
            <p className="text-muted-foreground">
              If you need to send an order back, open it from My orders and request a refund there.
            </p>
          </div>
          <Button asChild>
            <NavLink to={routePaths.accountOrders}>See my orders</NavLink>
          </Button>
        </div>
      ) : null}

      {data && data.refunds.length > 0 ? (
        <>
          <ul aria-label="Refund requests" className="flex flex-col gap-3">
            {data.refunds.map((refund) => (
              <li key={refund.id}>
                <NavLink
                  to={orderPath(refund.orderId)}
                  className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">Order {orderReference(refund.orderId)}</span>
                      <RefundStatusBadge status={refund.status} />
                    </div>
                    <span className="text-sm text-muted-foreground">{refundDetail(refund)}</span>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(refund.amountMinor, refund.currency)}
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </NavLink>
              </li>
            ))}
          </ul>
          <OlderNewer page={page} hasMore={data.hasMore} onPage={setPage} noun="requests" />
        </>
      ) : null}
    </div>
  );
}
