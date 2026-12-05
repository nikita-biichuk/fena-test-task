import type { ReactNode } from 'react';
import {
  CheckCircle2Icon,
  MailIcon,
  TimerIcon,
  TimerOffIcon,
  Undo2Icon,
  type LucideIcon,
} from 'lucide-react';
import { type Order } from '@/entities/order';
import { formatCountdown } from '@/shared/lib/time';
import { useCountdown } from '@/shared/lib/time';
import { useSessionUser } from '@/entities/session';
import { formatDateTime } from '@/shared/lib/time';
import { Separator } from '@/shared/ui/separator';
import { PayPanel } from './pay-panel';
import { RefundPanel } from './refund-panel';
import { ReorderPanel } from './reorder-panel';
import { TrackOrdersCard } from './track-orders-card';

interface PaymentStatusProps {
  order: Order;
  /** Browser time when `order` arrived, so the countdown follows the server's clock. */
  receivedAt: number;
  /** The private link token of a guest, sent with every request about this order. */
  token: string | undefined;
}

interface StatusLineProps {
  icon: LucideIcon;
  /** The bold first line. Without it, the children stand alone beside the icon. */
  title?: string;
  children: ReactNode;
  /** An announced status region around the title and text. */
  role?: 'status';
  /** Colors the icon with the destructive theme token. */
  destructive?: boolean;
}

/** An icon beside a bold line and a muted line, the shape of every status message of the payment card. */
function StatusLine({ icon: Icon, title, children, role, destructive }: StatusLineProps) {
  const text = <p className="text-sm text-muted-foreground">{children}</p>;
  return (
    <div className="flex items-start gap-3">
      <Icon
        className={`mt-0.5 size-5 shrink-0${destructive ? ' text-destructive' : ''}`}
        aria-hidden="true"
      />
      {title ? (
        <div className="flex flex-col gap-0.5" role={role}>
          <p className="font-medium">{title}</p>
          {text}
        </div>
      ) : (
        text
      )}
    </div>
  );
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

  if (order.status === 'refunded') {
    return (
      <div className="flex flex-col gap-4">
        <StatusLine icon={Undo2Icon} title="This order was refunded" role="status">
          The full amount was returned to you.
        </StatusLine>
        <RefundPanel order={order} />
      </div>
    );
  }

  if (order.status === 'paid') {
    return (
      <div className="flex flex-col gap-4">
        <StatusLine icon={CheckCircle2Icon} title="Payment received">
          Thank you. This order is paid.
        </StatusLine>
        <StatusLine icon={MailIcon}>
          A confirmation with these details is on its way to{' '}
          <span className="break-all">{order.email}</span>.
        </StatusLine>
        {sessionStatus === 'ready' && !user ? (
          <>
            <Separator />
            <TrackOrdersCard email={order.email} />
          </>
        ) : null}
        <RefundPanel order={order} />
      </div>
    );
  }

  if (order.status === 'expired') {
    return (
      <div className="flex flex-col gap-4">
        <StatusLine icon={TimerOffIcon} title="This order expired" role="status" destructive>
          It was not paid in time, so the items went back into stock.
        </StatusLine>
        <Separator />
        <ReorderPanel orderId={order.id} token={token} />
      </div>
    );
  }

  const timeIsUp = remaining !== null && remaining <= 0;
  if (timeIsUp) {
    return (
      <StatusLine icon={TimerOffIcon} title="The time to pay is up" role="status" destructive>
        We are closing this order. This page updates by itself.
      </StatusLine>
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
      <PayPanel orderId={order.id} token={token} />
    </div>
  );
}
