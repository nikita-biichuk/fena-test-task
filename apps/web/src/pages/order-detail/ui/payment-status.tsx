import { CheckCircle2Icon, MailIcon, TimerIcon, TimerOffIcon } from 'lucide-react';
import { formatCountdown, useCountdown, type Order } from '@/entities/order';
import { useSessionUser } from '@/entities/session';
import { formatDateTime } from '@/shared/lib/format-date';
import { Separator } from '@/shared/ui/separator';
import { PayPanel } from './pay-panel';
import { ReorderPanel } from './reorder-panel';
import { TrackOrdersCard } from './track-orders-card';

interface PaymentStatusProps {
  order: Order;
  /** Browser time when `order` arrived, so the countdown follows the server's clock. */
  receivedAt: number;
  /** The private link token of a guest, sent with every request about this order. */
  token: string | undefined;
}

/**
 * The payment side of the order page, by status. Pending: a countdown to `expiresAt` by the
 * server's clock and the simulated pay buttons. Paid: the receipt note, and for a guest the offer
 * to log in and track orders. Expired: why, and Reorder. The page polls, so a change from another
 * tab, the worker or the customer's own click shows up without a reload.
 */
export function PaymentStatus({ order, receivedAt, token }: PaymentStatusProps) {
  const remaining = useCountdown(order, receivedAt);
  const { status: sessionStatus, user } = useSessionUser();

  if (order.status === 'paid') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <CheckCircle2Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-0.5">
            <p className="font-medium">Payment received</p>
            <p className="text-sm text-muted-foreground">Thank you. This order is paid.</p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <MailIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            A confirmation with these details is on its way to{' '}
            <span className="break-all">{order.email}</span>.
          </p>
        </div>
        {sessionStatus === 'ready' && !user ? (
          <>
            <Separator />
            <TrackOrdersCard email={order.email} />
          </>
        ) : null}
      </div>
    );
  }

  if (order.status === 'expired') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <TimerOffIcon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <div className="flex flex-col gap-0.5" role="status">
            <p className="font-medium">This order expired</p>
            <p className="text-sm text-muted-foreground">
              It was not paid in time, so the items went back into stock.
            </p>
          </div>
        </div>
        <Separator />
        <ReorderPanel orderId={order.id} token={token} />
      </div>
    );
  }

  const timeIsUp = remaining !== null && remaining <= 0;
  if (timeIsUp) {
    return (
      <div className="flex items-start gap-3">
        <TimerOffIcon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="flex flex-col gap-0.5" role="status">
          <p className="font-medium">The time to pay is up</p>
          <p className="text-sm text-muted-foreground">
            We are closing this order. This page updates by itself.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <TimerIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <p className="text-sm text-muted-foreground">Time left to pay</p>
          <p
            role="timer"
            aria-label="Time left to pay"
            data-testid="order-countdown"
            className="text-3xl font-semibold tabular-nums"
          >
            {remaining === null ? '--:--' : formatCountdown(remaining)}
          </p>
          <p className="text-sm text-muted-foreground">
            Until {formatDateTime(order.expiresAt)}. The items are held for you until then.
          </p>
        </div>
      </div>
      <Separator />
      <PayPanel orderId={order.id} token={token} timeIsUp={timeIsUp} />
    </div>
  );
}
