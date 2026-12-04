import { CheckCircle2Icon, TimerIcon, TimerOffIcon } from 'lucide-react';
import { formatCountdown, useCountdown, type Order } from '@/entities/order';
import { formatDateTime } from '@/shared/lib/format-date';

interface OrderTimerProps {
  order: Order;
  /** Browser time when `order` arrived, so the countdown follows the server's clock. */
  receivedAt: number;
}

/**
 * The payment status in words: a countdown to `expiresAt` while the order is pending, based on
 * the server's time and not the browser clock, then the final state.
 */
export function OrderTimer({ order, receivedAt }: OrderTimerProps) {
  const remaining = useCountdown(order, receivedAt);

  if (order.status === 'paid') {
    return (
      <div className="flex items-start gap-3">
        <CheckCircle2Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">Payment received</p>
          <p className="text-sm text-muted-foreground">Thank you. This order is paid.</p>
        </div>
      </div>
    );
  }

  if (order.status === 'expired' || (remaining !== null && remaining <= 0)) {
    const expired = order.status === 'expired';
    return (
      <div className="flex items-start gap-3">
        <TimerOffIcon className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <div className="flex flex-col gap-0.5" role="status">
          <p className="font-medium">{expired ? 'This order expired' : 'The time to pay is up'}</p>
          <p className="text-sm text-muted-foreground">
            {expired
              ? 'It was not paid in time, so the items went back into stock.'
              : 'We are closing this order. This page updates by itself.'}
          </p>
        </div>
      </div>
    );
  }

  return (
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
          Until {formatDateTime(order.expiresAt)}. Payment opens here in the next update.
        </p>
      </div>
    </div>
  );
}
