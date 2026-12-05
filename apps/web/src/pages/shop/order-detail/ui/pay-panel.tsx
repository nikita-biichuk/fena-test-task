import { CheckCircle2Icon, CircleXIcon, TriangleAlertIcon } from 'lucide-react';
import type { PayOrderRequest } from '@fena-test-task/shared';
import type { PayOrderResponse } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS } from '@/entities/payment';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { usePayOrder } from '../api/pay-order-mutation';
import { payErrorMessage } from '../model/messages';

interface PayPanelProps {
  orderId: string;
  token: string | undefined;
}

/** Only a failed attempt, since a success replaces this panel. */
function failedResult(result: PayOrderResponse | undefined): PayOrderResponse | null {
  return result?.outcome === 'failed' ? result : null;
}

/**
 * Always shown while the order can be paid. A failed attempt keeps the order open, says why, and
 * lets the customer try again until the deadline.
 */
export function PayPanel({ orderId, token }: PayPanelProps) {
  const pay = usePayOrder(orderId, token);
  const failed = failedResult(pay.data);
  const asking: PayOrderRequest['simulate'] | undefined = pay.isPending ? pay.variables : undefined;
  const disabled = pay.isPending;

  function start(simulate: PayOrderRequest['simulate']) {
    if (!pay.isPending) pay.mutate(simulate);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Simulate a payment</h3>
        <p className="text-sm text-muted-foreground">
          This is a demo shop, so no real card is used. Pick the result you want to see.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
        <Button
          type="button"
          size="lg"
          className="h-11 flex-1 text-base"
          disabled={disabled}
          onClick={() => start('success')}
        >
          {asking === 'success' ? <Spinner /> : <CheckCircle2Icon aria-hidden="true" />}
          Pay (success)
        </Button>
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="h-11 flex-1 text-base"
          disabled={disabled}
          onClick={() => start('failure')}
        >
          {asking === 'failure' ? <Spinner /> : <CircleXIcon aria-hidden="true" />}
          Pay (fail)
        </Button>
      </div>

      <p role="status" className="sr-only">
        {pay.isPending ? 'Processing your payment.' : ''}
      </p>

      {failed ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>
            Payment failed{failed.reason ? `: ${PAYMENT_FAILURE_LABELS[failed.reason]}` : ''}
          </AlertTitle>
          <AlertDescription>
            Your order is still open and nothing was charged. Try again before the time runs out.
          </AlertDescription>
        </Alert>
      ) : null}

      {pay.isError ? <ErrorAlert>{payErrorMessage(pay.error)}</ErrorAlert> : null}
    </div>
  );
}
