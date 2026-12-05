import { CheckCircle2Icon, CircleXIcon } from 'lucide-react';
import type { PayOrderRequest } from '@fena-test-task/shared';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { usePayOrder } from '../api/pay-order-mutation';

interface PayPanelProps {
  orderId: string;
  token: string | undefined;
}

/** Shown while the order can be paid. */
export function PayPanel({ orderId, token }: PayPanelProps) {
  const pay = usePayOrder(orderId, token);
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
          variant="cta"
          size="lg"
          className="flex-1"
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
          className="flex-1"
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
    </div>
  );
}
