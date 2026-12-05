import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { type AdminOrderDetail } from '@fena-test-task/shared';
import { OrderStatusBadge, PriceBreakdown, PriceLines } from '@/entities/order';
import { orderReference } from '@fena-test-task/shared';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { adminOrderDetailQueries } from '../api/admin-order-detail-queries';
import { AdminTimeline } from './admin-timeline';
import { OrderFactsCard } from './order-facts-card';
import { PaymentsCard } from './payments-card';
import { RefundCard } from './refund-card';

/**
 * `/admin/orders/:orderId`: one order's full story. Lines and totals as they were charged (the
 * stored snapshots), every payment attempt, the refund, and the timeline of everything audited
 * about the order, with who did it.
 */
export function AdminOrderDetailPage() {
  const { orderId = '' } = useParams();
  const query = useQuery(adminOrderDetailQueries.detail(orderId));

  return (
    <AdminDetailFrame
      query={query}
      title="Order"
      back={{ to: routePaths.adminOrders, label: 'All orders' }}
      skeleton={
        <>
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </>
      }
      missingText="No order has this ID. It may have been mistyped."
      errorText="We could not load this order."
    >
      {(detail, back) => <OrderDetail detail={detail} back={back} />}
    </AdminDetailFrame>
  );
}

function OrderDetail({ detail, back }: { detail: AdminOrderDetail; back: React.ReactNode }) {
  const { order, payments, refund, timeline } = detail;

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
        actions={back}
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
              <PriceLines lines={order.lines} currency={order.currency} />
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
          <PaymentsCard payments={payments} />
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
          <RefundCard refund={refund} orderPaid={order.status === 'paid'} />
        </div>
      </div>
    </div>
  );
}
