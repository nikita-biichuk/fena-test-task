import { ArrowRightIcon, PackageIcon } from 'lucide-react';
import { Link } from 'react-router';
import { OrderRow } from '@/entities/order';
import type { AccountOverview } from '@/entities/account';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';

/** The newest orders, or a first step to the shop when there are none. */
export function LatestOrders({ orders }: { orders: AccountOverview['latestOrders'] }) {
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
        <PackageIcon className="size-8 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-1">
          <p className="text-lg font-medium">No orders yet</p>
          <p className="text-muted-foreground">
            When you place an order it shows up here, with its status and your spending.
          </p>
        </div>
        <Button asChild>
          <Link to={routePaths.storefront}>Browse products</Link>
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="latest-orders-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="latest-orders-heading" className="font-heading text-lg font-semibold">
          Latest orders
        </h2>
        <Button asChild variant="ghost" size="sm">
          <Link to={routePaths.accountOrders}>
            See all orders
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <ul className="flex flex-col gap-3">
        {orders.map((order) => (
          <li key={order.id}>
            <OrderRow order={order} />
          </li>
        ))}
      </ul>
    </section>
  );
}
