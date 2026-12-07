import { MailIcon, TimerOffIcon, Undo2Icon } from 'lucide-react';
import type { AdminOrderDetail } from '@fena-test-task/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { OrderActionDialog } from './order-action-dialog';

/** What can still be done to this order; the card is left out when nothing can. */
export function OrderActionsCard({ detail }: { detail: AdminOrderDetail }) {
  const { order, refund } = detail;
  const canExpire = order.status === 'pending';
  const canResend = order.status === 'paid' || order.status === 'refunded';
  const canRefund = order.status === 'paid' && (refund === null || refund.status === 'rejected');
  if (!canExpire && !canResend && !canRefund) return null;

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          Actions
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {canExpire ? (
          <OrderActionDialog orderId={order.id} action="expire" icon={TimerOffIcon} />
        ) : null}
        {canResend ? (
          <OrderActionDialog orderId={order.id} action="resend_confirmation" icon={MailIcon} />
        ) : null}
        {canRefund ? (
          <OrderActionDialog orderId={order.id} action="open_refund" icon={Undo2Icon} />
        ) : null}
      </CardContent>
    </Card>
  );
}
