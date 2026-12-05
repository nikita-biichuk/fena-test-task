import { CheckCircle2Icon, CircleXIcon, TriangleAlertIcon } from 'lucide-react';
import { orderReference } from '@fena-test-task/shared';
import type { AdminRefund } from '@/entities/refund';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { useApproveRefund } from '../api/approve-refund-mutation';
import { useSimulateRefund } from '../api/simulate-refund-mutation';
import { adminRefundErrorMessage } from '../model/messages';
import { RejectRefundDialog } from './reject-refund-dialog';

/**
 * Requested: approve or reject with a reason. Approved, or failed (a retry): the two Simulate
 * buttons. Processing: wait, the worker is on it. Rejected and refunded are final.
 */
export function RefundActions({ refund }: { refund: AdminRefund }) {
  const approve = useApproveRefund(refund.id);
  const simulate = useSimulateRefund(refund.id);
  const error = approve.error ?? simulate.error;

  return (
    <div className="flex flex-col items-start gap-2">
      {refund.status === 'requested' ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            aria-label={`Approve the refund for order ${orderReference(refund.orderId)}`}
            disabled={approve.isPending}
            onClick={() => approve.mutate()}
          >
            {approve.isPending ? <Spinner /> : null}
            Approve
          </Button>
          <RejectRefundDialog
            refundId={refund.id}
            label={`order ${orderReference(refund.orderId)}`}
          />
        </div>
      ) : null}

      {refund.status === 'approved' || refund.status === 'refund_failed' ? (
        <div
          role="group"
          aria-label={`Simulate the provider outcome for order ${orderReference(refund.orderId)}`}
          className="flex flex-wrap gap-2"
        >
          <Button
            type="button"
            size="sm"
            disabled={simulate.isPending}
            onClick={() => simulate.mutate('success')}
          >
            {simulate.isPending && simulate.variables === 'success' ? (
              <Spinner />
            ) : (
              <CheckCircle2Icon aria-hidden="true" />
            )}
            Simulate refund success
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={simulate.isPending}
            onClick={() => simulate.mutate('failure')}
          >
            {simulate.isPending && simulate.variables === 'failure' ? (
              <Spinner />
            ) : (
              <CircleXIcon aria-hidden="true" />
            )}
            Simulate refund failure
          </Button>
        </div>
      ) : null}

      {refund.status === 'refund_failed' ? (
        <p className="text-xs text-muted-foreground">
          The last attempt failed, and the customer is not told. Retry with the buttons above.
        </p>
      ) : null}

      {refund.status === 'processing' ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Spinner className="size-3" />
          Simulating {refund.simulatedOutcome ?? 'the outcome'}, the worker is on it.
        </p>
      ) : null}

      {refund.status === 'rejected' || refund.status === 'refunded' ? (
        <p className="text-xs text-muted-foreground">No further action.</p>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
          <TriangleAlertIcon className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {adminRefundErrorMessage(error)}
        </p>
      ) : null}
    </div>
  );
}
