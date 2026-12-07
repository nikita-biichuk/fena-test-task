import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { orderReference, type AdminOrderDetail } from '@fena-test-task/shared';
import { OrderStatusBadge, PriceBreakdown, PriceLines } from '@/entities/order';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { adminLinks, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { CardSkeleton } from '@/shared/ui/skeleton-shapes';
import { adminOrderDetailQueries } from '../api/admin-order-detail-queries';
import { AdminTimeline } from './admin-timeline';
import { OrderActionsCard } from './order-actions-card';
import { OrderFactsCard } from './order-facts-card';
import { PaymentsCard } from './payments-card';
import { RefundCard } from './refund-card';

/** `/admin/orders/:orderId`: the amounts are the stored snapshots, as they were charged. */
export function AdminOrderDetailPage() {
  const { orderId = '' } = useParams();
  const query = useQuery(adminOrderDetailQueries.detail(orderId));

  return (
    <AdminDetailFrame
      query={query}
      title="Order"
      back={{ to: routePaths.adminOrders, label: 'All orders' }}
      skeleton={
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex flex-col gap-6">
            <CardSkeleton lines={5} />
            <CardSkeleton lines={4} />
          </div>
          <CardSkeleton lines={6} />
        </div>
      }
      missingText="No order has this ID. It may have been mistyped."
      errorText="We could not load this order."
    >
      {(detail, back) => <OrderDetail detail={detail} back={back} />}
    </AdminDetailFrame>
  );
}

function OrderDetail({ detail, back }: { detail: AdminOrderDetail; back: React.ReactNode }) {
  const { order, customer, payments, refund, timeline } = detail;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={`Order ${orderReference(order.id)}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <span>
              Placed {formatDateTime(order.createdAt)} ·{' '}
              <span className="font-mono text-xs">{order.id}</span>
            </span>
          </span>
        }
        actions={
          <>
            {back}
            {customer ? (
              <Button asChild variant="outline" size="sm">
                <Link to={adminLinks.orders({ customerId: customer.id })}>
                  Customer's other orders
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Items and totals
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <PriceLines lines={order.lines} currency={order.currency} linkProducts />
              <PriceBreakdown
                totals={order}
                currency={order.currency}
                vatRatePercent={order.vatRatePercent}
                coupon={order.coupon}
              />
              <p className="text-xs text-muted-foreground">
                These are the amounts stored when the order was placed. They are never recalculated.
              </p>
            </CardContent>
          </Card>
          <PaymentsCard payments={payments} orderId={order.id} />
          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Timeline
              </CardTitle>
            </CardHeader>
            <CardContent>
              <AdminTimeline entries={timeline} />
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <OrderFactsCard detail={detail} />
          <OrderActionsCard detail={detail} />
          <RefundCard refund={refund} orderPaid={order.status === 'paid'} />
        </div>
      </div>
    </div>
  );
}
