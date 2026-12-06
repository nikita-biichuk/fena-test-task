import { useQuery } from '@tanstack/react-query';
import { accountQueries } from '@/entities/account';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { LatestOrders } from './latest-orders';
import { OverviewSkeleton } from './overview-skeleton';
import { PendingOrderBanner } from './pending-order-banner';
import { StatCards } from './stat-cards';

/** `/account`: who you are, what you spent, what waits for payment and the newest orders. */
export function OverviewPage() {
  const query = useQuery(accountQueries.overview());
  const overview = query.data;
  const hasOrders = overview ? overview.latestOrders.length > 0 : false;

  return (
    <div className="flex flex-col gap-6">
      <title>Overview · Fena Test Task</title>
      {query.isPending ? <OverviewSkeleton /> : null}
      {query.isError && !overview ? (
        <>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Overview</h1>
          <LoadErrorAlert
            text="We could not load your overview."
            error={query.error}
            onRetry={query.refetch}
          />
        </>
      ) : null}
      {overview ? (
        <>
          <header className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Hello, {overview.name}
            </h1>
            <p className="max-w-prose text-sm text-muted-foreground">
              Here is where your orders and payments stand.
            </p>
          </header>
          {overview.pendingOrders.map((order, index) => (
            <PendingOrderBanner
              key={order.id}
              order={order}
              serverTime={overview.serverTime}
              receivedAt={query.dataUpdatedAt}
              main={index === 0}
            />
          ))}
          {hasOrders ? <StatCards overview={overview} /> : null}
          <LatestOrders orders={overview.latestOrders} />
        </>
      ) : null}
    </div>
  );
}
