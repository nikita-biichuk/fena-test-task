import { formatMoney } from '@fena-test-task/shared';
import { RefundStatusBadge, type CustomerRefund } from '@/entities/refund';
import { formatDateTime } from '@/shared/lib/time';

/** What the customer is told about a refund that is on its way or done. */
function refundNote(refund: CustomerRefund): string {
  switch (refund.status) {
    case 'requested':
      return 'We received your request. A member of our team will look at it, and you hear from us by email if it is rejected or once the money is on its way back.';
    case 'approved':
      return 'Your request was approved. The refund is being prepared.';
    case 'processing':
      return 'We are sending the money back. This page updates by itself.';
    case 'refunded':
      return 'The full amount was refunded. A confirmation was emailed to you.';
    case 'rejected':
      return 'Your request was not approved.';
  }
}

/** The status of a refund, what it means, and the reason it was rejected. */
export function RefundSummary({ refund }: { refund: CustomerRefund }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="Refund status">
      <div className="flex flex-wrap items-center gap-2">
        <RefundStatusBadge status={refund.status} />
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatMoney(refund.amountMinor, refund.currency)} · requested{' '}
          {formatDateTime(refund.requestedAt)}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{refundNote(refund)}</p>
      {refund.status === 'rejected' && refund.rejectionReason ? (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-medium">Reason: </span>
          {refund.rejectionReason}
        </p>
      ) : null}
    </div>
  );
}
