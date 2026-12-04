import {
  CheckCircle2Icon,
  CircleDotIcon,
  MailCheckIcon,
  PackagePlusIcon,
  ThumbsUpIcon,
  TimerOffIcon,
  Undo2Icon,
  XCircleIcon,
} from 'lucide-react';
import { formatDateTime } from '@/shared/lib/format-date';
import { PAYMENT_FAILURE_LABELS, type OrderTimelineEntry } from '../model/types';

interface OrderTimelineProps {
  entries: readonly OrderTimelineEntry[];
}

function EntryIcon({ entry }: { entry: OrderTimelineEntry }) {
  const className = 'size-4';
  switch (entry.kind) {
    case 'created':
      return <PackagePlusIcon className={className} aria-hidden="true" />;
    case 'payment_attempt':
      return entry.outcome === 'failed' ? (
        <XCircleIcon className={`${className} text-destructive`} aria-hidden="true" />
      ) : (
        <CircleDotIcon className={className} aria-hidden="true" />
      );
    case 'paid':
      return <CheckCircle2Icon className={className} aria-hidden="true" />;
    case 'expired':
      return <TimerOffIcon className={`${className} text-destructive`} aria-hidden="true" />;
    case 'confirmation_email_sent':
      return <MailCheckIcon className={className} aria-hidden="true" />;
    case 'refund_requested':
      return <Undo2Icon className={className} aria-hidden="true" />;
    case 'refund_approved':
      return <ThumbsUpIcon className={className} aria-hidden="true" />;
    case 'refund_rejected':
      return <XCircleIcon className={`${className} text-destructive`} aria-hidden="true" />;
    case 'refunded':
      return <CheckCircle2Icon className={className} aria-hidden="true" />;
  }
}

/**
 * What happened to an order, oldest first: placed, each payment attempt with its outcome and
 * reason, paid or expired, and the confirmation email. It only shows what the server sends: a
 * time, a label, and for attempts the outcome and failure reason.
 */
export function OrderTimeline({ entries }: OrderTimelineProps) {
  return (
    <ol aria-label="Order timeline" className="flex flex-col">
      {entries.map((entry, index) => (
        <li key={`${entry.at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
          {index < entries.length - 1 ? (
            <span aria-hidden="true" className="absolute top-7 bottom-0 left-3.5 w-px bg-border" />
          ) : null}
          <span className="z-10 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
            <EntryIcon entry={entry} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
            <p className="text-sm font-medium">{entry.label}</p>
            {entry.reason ? (
              <p className="text-sm text-muted-foreground">
                {PAYMENT_FAILURE_LABELS[entry.reason]}
              </p>
            ) : null}
            <time dateTime={entry.at} className="text-xs text-muted-foreground tabular-nums">
              {formatDateTime(entry.at)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
