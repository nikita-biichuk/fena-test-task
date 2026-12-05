import { Link } from 'react-router';
import { formatMoney, type AdminOrderDetail } from '@fena-test-task/shared';
import { AdminRefundStatusBadge, REFUND_FAILURE_LABELS } from '@/entities/refund';
import { routePaths } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';

interface RefundCardProps {
  refund: AdminOrderDetail['refund'];
  /** Whether the order was paid: only then can a refund be asked for. */
  orderPaid: boolean;
}

/** The refund of an order, if there is one, and a link to it in the refunds queue. */
export function RefundCard({ refund, orderPaid }: RefundCardProps) {
  return (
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
            {orderPaid ? 'No refund was asked for.' : 'This order cannot be refunded yet.'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
