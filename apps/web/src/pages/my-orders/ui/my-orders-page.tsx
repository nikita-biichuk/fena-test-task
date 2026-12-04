import { useState } from 'react';
import { PackageIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { OrderStatusBadge, orderQueries, orderReference } from '@/entities/order';
import { isOpenRefund, RefundStatusBadge, refundQueries } from '@/entities/refund';
import { orderPath, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/format-date';
import { Button } from '@/shared/ui/button';
import { CustomerListPage } from '@/shared/ui/customer-list-page';
import { ListRowLink } from '@/shared/ui/list-row-link';

/** `/account/orders`: the logged in customer's orders, newest first, each opening its order page. */
export function MyOrdersPage() {
  const [page, setPage] = useState(1);
  const orders = useQuery(orderQueries.list(page));
  // A refund on its way shows next to its order. A failed read of the refunds only hides the badges.
  const refunds = useQuery(refundQueries.list());
  const openRefunds = new Map(
    (refunds.data?.refunds ?? [])
      .filter((refund) => isOpenRefund(refund.status))
      .map((refund) => [refund.orderId, refund]),
  );

  return (
    <CustomerListPage
      documentTitle="My orders"
      heading="My orders"
      description="Newest first. Open an order to see its items, VAT and status."
      query={orders}
      page={page}
      onPage={setPage}
      noun="orders"
      loadingLabel="Loading your orders"
      skeletonCount={3}
      skeletonClassName="h-20 rounded-xl"
      errorText="We could not load your orders."
      isEmpty={(data) => data.orders.length === 0}
      empty={{
        icon: PackageIcon,
        title: 'No orders yet',
        hint: 'When you place an order it shows up here.',
        action: (
          <Button asChild>
            <NavLink to={routePaths.storefront}>Browse products</NavLink>
          </Button>
        ),
      }}
    >
      {(data) =>
        data.orders.map((order) => {
          const openRefund = openRefunds.get(order.id);
          return (
            <li key={order.id}>
              <ListRowLink
                to={orderPath(order.id)}
                trailing={formatMoney(order.totalMinor, order.currency)}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">Order {orderReference(order.id)}</span>
                  <OrderStatusBadge status={order.status} />
                  {openRefund ? <RefundStatusBadge status={openRefund.status} /> : null}
                </div>
                <span className="text-sm text-muted-foreground">
                  {formatDateTime(order.createdAt)} · {order.itemCount}{' '}
                  {order.itemCount === 1 ? 'item' : 'items'}
                </span>
              </ListRowLink>
            </li>
          );
        })
      }
    </CustomerListPage>
  );
}
