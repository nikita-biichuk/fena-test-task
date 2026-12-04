import type {
  OrderTimelineEntry,
  PaymentFailureReason,
  PaymentOutcome,
} from '@fena-test-task/shared';
import { PAYMENT_FAILURE_REASONS } from '@fena-test-task/shared';

/** The parts of an audit row the timeline reads. Anything else on the row is never looked at. */
export interface TimelineSource {
  occurredAt: Date;
  action: string;
  metadata: {
    attempt?: number | undefined;
    reason?: string | undefined;
    emailType?: string | undefined;
  };
}

const isFailureReason = (value: string | undefined): value is PaymentFailureReason =>
  (PAYMENT_FAILURE_REASONS as readonly string[]).includes(value ?? '');

function attemptEntry(row: TimelineSource, outcome: PaymentOutcome): OrderTimelineEntry {
  const number = row.metadata.attempt;
  const label = `Payment attempt${number ? ` ${number}` : ''} ${outcome}`;
  return {
    at: row.occurredAt.toISOString(),
    kind: 'payment_attempt',
    label,
    outcome,
    ...(outcome === 'failed' && isFailureReason(row.metadata.reason)
      ? { reason: row.metadata.reason }
      : {}),
  };
}

/**
 * Builds the order timeline from the order's audit rows, oldest first. An entry is built field by
 * field from a whitelist (time, label, and for payment attempts the outcome and failure reason),
 * so nothing else on the audit row (IP, user agent, request ID, error text, amounts) can leak.
 */
export function buildTimeline(rows: readonly TimelineSource[]): OrderTimelineEntry[] {
  const entries: OrderTimelineEntry[] = [];
  for (const row of rows) {
    const at = row.occurredAt.toISOString();
    switch (row.action) {
      case 'order.created':
        entries.push({ at, kind: 'created', label: 'Order placed' });
        break;
      case 'payment.attempt_succeeded':
        entries.push(attemptEntry(row, 'succeeded'));
        break;
      case 'payment.attempt_failed':
        entries.push(attemptEntry(row, 'failed'));
        break;
      case 'order.paid':
        entries.push({ at, kind: 'paid', label: 'Order paid' });
        break;
      case 'order.expired':
        entries.push({ at, kind: 'expired', label: 'Order expired' });
        break;
      case 'refund.requested':
        entries.push({ at, kind: 'refund_requested', label: 'Refund requested' });
        break;
      case 'refund.approved':
        entries.push({ at, kind: 'refund_approved', label: 'Refund approved' });
        break;
      case 'refund.rejected':
        entries.push({ at, kind: 'refund_rejected', label: 'Refund rejected' });
        break;
      case 'order.refunded':
        entries.push({ at, kind: 'refunded', label: 'Order refunded' });
        break;
      case 'notification.email_sent':
        if (row.metadata.emailType === 'order_confirmation') {
          entries.push({ at, kind: 'confirmation_email_sent', label: 'Confirmation email sent' });
        }
        break;
      default:
        break;
    }
  }
  return entries;
}
