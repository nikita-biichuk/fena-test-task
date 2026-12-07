import { CheckCircle2Icon, CheckIcon, CircleXIcon } from 'lucide-react';
import { orderReference } from '@fena-test-task/shared';
import type { AdminRefund } from '@/entities/refund';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { useApproveRefund } from '../api/approve-refund-mutation';
import { useSimulateRefund } from '../api/simulate-refund-mutation';
import { RejectRefundDialog } from './reject-refund-dialog';

/** The admin actions for a refund's status: decide, simulate, wait or none when final. */
export function RefundActions({ refund }: { refund: AdminRefund }) {
  const approve = useApproveRefund(refund.id);
  const simulate = useSimulateRefund(refund.id);

  return (
    <div className="flex flex-col items-start gap-2">
      {refund.status === 'requested' ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="success-soft"
            size="sm"
            aria-label={`Approve the refund for order ${orderReference(refund.orderId)}`}
            disabled={approve.isPending}
            onClick={() => approve.mutate()}
          >
            {approve.isPending ? <Spinner /> : <CheckIcon aria-hidden="true" />}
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
            variant="success-soft"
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
            variant="destructive-soft"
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
    </div>
  );
}
