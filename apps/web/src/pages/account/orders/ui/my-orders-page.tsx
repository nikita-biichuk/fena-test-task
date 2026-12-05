import { PackageIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { formatMoney } from '@fena-test-task/shared';
import { OrderStatusBadge, orderQueries } from '@/entities/order';
import { orderReference } from '@fena-test-task/shared';
import { isOpenRefund, RefundStatusBadge, refundQueries } from '@/entities/refund';
import { orderPath, routePaths } from '@/shared/config';
import { useCursorParam } from '@/shared/lib/use-list-params';
import { formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { CustomerListPage } from '@/shared/ui/customer-list-page';
import { ListRowLink } from '@/shared/ui/list-row-link';

/** `/account/orders`: the logged in customer's orders, newest first, each opening its order page. */
export function MyOrdersPage() {
  const { cursor, setCursor } = useCursorParam();
  const orders = useQuery(orderQueries.list(cursor));
  // A refund on its way shows next to its order. A failed read of the refunds only hides the badges.
  const refunds = useQuery(refundQueries.list());
  const openRefunds = new Map(
    (refunds.data?.items ?? [])
      .filter((refund) => isOpenRefund(refund.status))
      .map((refund) => [refund.orderId, refund]),
  );

  return (
    <CustomerListPage
      documentTitle="My orders"
      heading="My orders"
      description="Newest first. Open an order to see its items, VAT and status."
      query={orders}
      onCursor={setCursor}
      noun="orders"
      loadingLabel="Loading your orders"
      skeletonCount={3}
      skeletonClassName="h-20 rounded-xl"
      errorText="We could not load your orders."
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
      {(items) =>
        items.map((order) => {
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
