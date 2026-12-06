import { ClockIcon, TimerOffIcon } from 'lucide-react';
import { Link } from 'react-router';
import { formatMoney, orderReference } from '@fena-test-task/shared';
import type { OverviewPendingOrder } from '@/entities/account';
import { orderPath } from '@/shared/config';
import { formatCountdown, useCountdown } from '@/shared/lib/time';
import { Button } from '@/shared/ui/button';

interface PendingOrderBannerProps {
  order: OverviewPendingOrder;
  /** The server's clock when the Overview was read, so the countdown ignores the browser's. */
  serverTime: string;
  receivedAt: number;
  /** Only one Pay link on the screen is the main button. */
  main: boolean;
}

/** An order waiting for payment, with the time left and the way to pay. */
export function PendingOrderBanner({
  order,
  serverTime,
  receivedAt,
  main,
}: PendingOrderBannerProps) {
  const remaining = useCountdown({ expiresAt: order.expiresAt, serverTime }, receivedAt);
  const reference = orderReference(order.id);
  const timeUp = remaining === 0;
  const Icon = timeUp ? TimerOffIcon : ClockIcon;

  return (
    <section
      aria-label={`Order ${reference} is waiting for payment`}
      className="flex flex-wrap items-center gap-4 rounded-xl border border-warning bg-card p-4"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground"
      >
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
        <p className="font-medium">
          Order {reference} is waiting for payment
          <span className="font-normal text-muted-foreground">
            {' '}
            · {formatMoney(order.totalMinor, order.currency)}
          </span>
        </p>
        <p className="text-sm text-muted-foreground">
          {timeUp ? (
            'Time is up. This order expires any moment.'
          ) : (
            <>
              Pay within{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {remaining === null ? '--:--' : formatCountdown(remaining)}
              </span>{' '}
              or it expires.
            </>
          )}
        </p>
      </div>
      {timeUp ? null : (
        <Button asChild variant={main ? 'default' : 'outline'}>
          <Link to={orderPath(order.id)} aria-label={`Pay for order ${reference}`}>
            Pay
          </Link>
        </Button>
      )}
    </section>
  );
}
