import { ArrowLeftIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, useLocation, useParams } from 'react-router';
import {
  OrderStatusBadge,
  orderQueries,
  OrderTimeline,
  orderReference,
  PriceBreakdown,
  PriceLines,
} from '@/entities/order';
import { useSessionUser } from '@/entities/session';
import { isApiError } from '@/shared/api';
import { COUNTRY_LABELS, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { orderTokenFromHash } from '../lib/order-token';
import { PaymentStatus } from './payment-status';
import { PrivateLinkCard } from './private-link-card';

/**
 * `/orders/:orderId`: lines, discount, VAT, total, status and a countdown to expiry by the
 * server's clock. A guest opens it with the private token in the address fragment, the owner with
 * their session. Anyone else is told it was not found.
 */
export function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const location = useLocation();
  const token = orderTokenFromHash(location.hash);
  const { user } = useSessionUser();
  const order = useQuery(orderQueries.detail(orderId, token));
  const timeline = useQuery({
    ...orderQueries.timeline(orderId, token),
    enabled: order.isSuccess,
  });
  const data = order.data;
  const notFound = isApiError(order.error, 'NOT_FOUND');

  return (
    <div className="flex flex-col gap-6">
      <title>{data ? `Order ${orderReference(data.id)} · Fena shop` : 'Order · Fena shop'}</title>
      <NavLink
        to={user?.kind === 'customer' ? routePaths.accountOrders : routePaths.storefront}
        className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeftIcon className="size-4" aria-hidden="true" />
        {user?.kind === 'customer' ? 'My orders' : 'Back to the shop'}
      </NavLink>

      {order.isPending ? (
        <div aria-busy="true" aria-label="Loading your order" className="flex flex-col gap-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : null}

      {notFound ? (
        <div className="flex max-w-xl flex-col items-start gap-4 rounded-xl bg-muted p-6">
          <h1 className="text-2xl font-semibold tracking-tight">We could not find this order</h1>
          <p className="text-muted-foreground">
            The link may be incomplete or wrong. If you placed the order as a guest, open the
            private link you were given with it. If you have an account, log in to see your orders.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <NavLink to={routePaths.login}>Log in</NavLink>
            </Button>
            <Button asChild variant="outline">
              <NavLink to={routePaths.storefront}>Back to the shop</NavLink>
            </Button>
          </div>
        </div>
      ) : null}

      {order.isError && !notFound ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load this order.
            <Button type="button" variant="outline" size="sm" onClick={() => void order.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {data ? (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Order {orderReference(data.id)}
              </h1>
              <p className="text-sm text-muted-foreground">
                Placed {formatDateTime(data.createdAt)} for{' '}
                <span className="break-all">{data.email}</span>
              </p>
            </div>
            <OrderStatusBadge status={data.status} />
          </header>

          <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  <h2>Items</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                <PriceLines lines={data.lines} currency={data.currency} />
                <PriceBreakdown
                  totals={data}
                  currency={data.currency}
                  vatRatePercent={data.vatRatePercent}
                  coupon={data.coupon}
                />
                <p className="text-xs text-muted-foreground">
                  Prices in {data.currency}. VAT at {data.vatRatePercent}% for{' '}
                  {COUNTRY_LABELS[data.country]}.
                </p>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    <h2>Payment</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <PaymentStatus order={data} receivedAt={order.dataUpdatedAt} token={token} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    <h2>Activity</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {timeline.isPending ? (
                    <div
                      aria-busy="true"
                      aria-label="Loading the activity"
                      className="flex flex-col gap-3"
                    >
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  ) : null}
                  {timeline.isError ? (
                    <p className="text-sm text-muted-foreground">
                      We could not load the activity.{' '}
                      <button
                        type="button"
                        onClick={() => void timeline.refetch()}
                        className="rounded-sm underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        Try again
                      </button>
                    </p>
                  ) : null}
                  {timeline.data ? <OrderTimeline entries={timeline.data.entries} /> : null}
                </CardContent>
              </Card>
              {token ? (
                <Card>
                  <CardContent>
                    <PrivateLinkCard />
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
