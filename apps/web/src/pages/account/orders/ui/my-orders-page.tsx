import { PackageIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { OrderRow, orderQueries } from '@/entities/order';
import { isOpenRefund, RefundStatusBadge, refundQueries } from '@/entities/refund';
import { routePaths } from '@/shared/config';
import { usePagingParams } from '@/shared/lib/use-list-params';
import { Button } from '@/shared/ui/button';
import { AccountListFrame } from '@/widgets/account-list';

/** `/account/orders` */
export function MyOrdersPage() {
  const paging = usePagingParams();
  const orders = useQuery(orderQueries.list(paging));
  // A refund on its way shows next to its order; a failed refunds read only hides the badges.
  const refunds = useQuery(refundQueries.list());
  const openRefunds = new Map(
    (refunds.data?.items ?? [])
      .filter((refund) => isOpenRefund(refund.status))
      .map((refund) => [refund.orderId, refund]),
  );

  return (
    <AccountListFrame
      documentTitle="My orders"
      heading="My orders"
      description="Newest first. Open an order to see its items, VAT and status."
      query={orders}
      paging={paging}
      noun="orders"
      loadingLabel="Loading your orders"
      skeletonCount={3}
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
              <OrderRow
                order={order}
                extraBadges={openRefund ? <RefundStatusBadge status={openRefund.status} /> : null}
              />
            </li>
          );
        })
      }
    </AccountListFrame>
  );
}
