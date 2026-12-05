import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { formatMoney, type AdminOrderDetail } from '@fena-test-task/shared';
import { OrderStatusBadge, PriceBreakdown, PriceLines } from '@/entities/order';
import { orderReference } from '@fena-test-task/shared';
import { AdminRefundStatusBadge, REFUND_FAILURE_LABELS } from '@/entities/refund';
import { PAYMENT_FAILURE_LABELS, PaymentOutcomeBadge } from '@/entities/payment';
import { AdminDetailFrame, AdminPageHeader } from '@/widgets/admin-layout';
import { COUNTRY_LABELS, routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { adminOrderDetailQueries } from '../api/admin-order-detail-queries';
import { AdminTimeline } from './admin-timeline';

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
  const { order, customer, payments, refund, timeline } = detail;
  const reference = orderReference(order.id);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={`Order ${reference}`}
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

          <Card>
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Payment attempts
              </CardTitle>
            </CardHeader>
            <CardContent>
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No one has tried to pay this order yet.
                </p>
              ) : (
                <Table aria-label="Payment attempts" style={{ minWidth: '28rem' }}>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead scope="col">Time</TableHead>
                      <TableHead scope="col">Outcome</TableHead>
                      <TableHead scope="col">Amount</TableHead>
                      <TableHead scope="col">Provider reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((payment) => (
                      <TableRow key={payment.id}>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          <time dateTime={payment.createdAt}>
                            {formatDateTime(payment.createdAt)}
                          </time>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <PaymentOutcomeBadge outcome={payment.outcome} />
                            {payment.reason ? (
                              <span className="text-xs text-muted-foreground">
                                {PAYMENT_FAILURE_LABELS[payment.reason]}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatMoney(payment.amountMinor, payment.currency)}
                        </TableCell>
                        <TableCell className="font-mono text-xs break-all text-muted-foreground">
                          {payment.providerReference ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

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
          <Card size="sm">
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Order
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Customer</dt>
                <dd className="min-w-0 break-words">
                  {customer ? (
                    <span className="font-medium">{customer.name}</span>
                  ) : (
                    'Unknown customer'
                  )}
                  <br />
                  {/* The email stored on the order when it was placed. */}
                  <span className="text-muted-foreground">{order.email}</span>
                </dd>
                <dt className="text-muted-foreground">Delivery</dt>
                <dd>{COUNTRY_LABELS[order.country]}</dd>
                <dt className="text-muted-foreground">Currency</dt>
                <dd>{order.currency}</dd>
                <dt className="text-muted-foreground">VAT rate</dt>
                <dd>{order.vatRatePercent}%</dd>
                <dt className="text-muted-foreground">Coupon</dt>
                <dd>
                  {order.coupon
                    ? `${order.coupon.code} (${order.coupon.discountPercentage}%)`
                    : 'None'}
                </dd>
                <dt className="text-muted-foreground">Expires</dt>
                <dd>{formatDateTime(order.expiresAt)}</dd>
                <dt className="text-muted-foreground">Paid</dt>
                <dd>{detail.paidAt ? formatDateTime(detail.paidAt) : 'Not paid'}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle role="heading" aria-level={2}>
                Refund
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-start gap-2 text-sm">
              {refund ? (
                <>
                  <AdminRefundStatusBadge status={refund.status} />
                  <p className="tabular-nums">
                    {formatMoney(refund.amountMinor, refund.currency)}, asked{' '}
                    {formatDateTime(refund.requestedAt)}
                  </p>
                  {refund.status === 'rejected' && refund.rejectionReason ? (
                    <p className="text-muted-foreground">Reason: {refund.rejectionReason}</p>
                  ) : null}
                  {refund.status === 'refund_failed' && refund.failureReason ? (
                    <p className="text-muted-foreground">
                      Last attempt: {REFUND_FAILURE_LABELS[refund.failureReason]}
                    </p>
                  ) : null}
                  <Button asChild variant="outline" size="sm">
                    <Link to={routePaths.adminRefunds + '?status=' + refund.status}>
                      Open in the refunds queue
                    </Link>
                  </Button>
                </>
              ) : (
                <p className="text-muted-foreground">
                  {order.status === 'paid'
                    ? 'No refund was asked for.'
                    : 'This order cannot be refunded yet.'}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
