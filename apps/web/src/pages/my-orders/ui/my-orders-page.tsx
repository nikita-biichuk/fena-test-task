import { useState } from 'react';
import { ChevronRightIcon, PackageIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { OrderStatusBadge, orderQueries, orderReference } from '@/entities/order';
import { isOpenRefund, RefundStatusBadge, refundQueries } from '@/entities/refund';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { OlderNewer } from '@/shared/ui/older-newer';
import { Skeleton } from '@/shared/ui/skeleton';

/** `/account/orders`: the logged in customer's orders, newest first, each opening its order page. */
export function MyOrdersPage() {
  const [page, setPage] = useState(1);
  const orders = useQuery(orderQueries.list(page));
  // A refund on its way shows next to its order. A failed read of the refunds only hides the badges.
  const refunds = useQuery(refundQueries.list());
  const data = orders.data;
  const openRefunds = new Map(
    (refunds.data?.refunds ?? [])
      .filter((refund) => isOpenRefund(refund.status))
      .map((refund) => [refund.orderId, refund]),
  );

  return (
    <div className="flex flex-col gap-6">
      <title>My orders · Fena shop</title>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My orders</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Newest first. Open an order to see its items, VAT and status.
        </p>
      </header>

      {orders.isPending ? (
        <div aria-busy="true" aria-label="Loading your orders" className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : null}

      {orders.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load your orders.
            <Button type="button" variant="outline" size="sm" onClick={() => void orders.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {data && data.orders.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <PackageIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">No orders yet</p>
            <p className="text-muted-foreground">When you place an order it shows up here.</p>
          </div>
          <Button asChild>
            <NavLink to={routePaths.storefront}>Browse products</NavLink>
          </Button>
        </div>
      ) : null}

      {data && data.orders.length > 0 ? (
        <>
          <ul className="flex flex-col gap-3">
            {data.orders.map((order) => {
              const openRefund = openRefunds.get(order.id);
              return (
                <li key={order.id}>
                  <NavLink
                    to={orderPath(order.id)}
                    className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">Order {orderReference(order.id)}</span>
                        <OrderStatusBadge status={order.status} />
                        {openRefund ? <RefundStatusBadge status={openRefund.status} /> : null}
                      </div>
                      <span className="text-sm text-muted-foreground">
                        {formatDateTime(order.createdAt)} · {order.itemCount}{' '}
                        {order.itemCount === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {formatMoney(order.totalMinor, order.currency)}
                    </span>
                    <ChevronRightIcon
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </NavLink>
                </li>
              );
            })}
          </ul>
          <OlderNewer page={page} hasMore={data.hasMore} onPage={setPage} noun="orders" />
        </>
      ) : null}
    </div>
  );
}
