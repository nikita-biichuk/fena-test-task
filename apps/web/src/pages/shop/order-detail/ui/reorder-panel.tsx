import { Loader2Icon, RotateCcwIcon, TriangleAlertIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useCart } from '@/entities/cart';
import { reorderHandoffState } from '@/entities/order';
import { isRateLimited, rateLimitedMessage } from '@/shared/api';
import { routePaths } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { useReorder } from '../api/reorder-mutation';

interface ReorderPanelProps {
  orderId: string;
  token: string | undefined;
}

/**
 * Reorder for an expired order. The server works out what can still be bought, the browser cart
 * is refilled with it, and checkout opens with a fresh quote and a note of what changed. Nothing
 * is ordered until the customer confirms at checkout.
 */
export function ReorderPanel({ orderId, token }: ReorderPanelProps) {
  const reorder = useReorder(orderId, token);
  const cart = useCart();
  const navigate = useNavigate();
  const nothingLeft = reorder.data !== undefined && reorder.data.items.length === 0;

  function start() {
    reorder.mutate(undefined, {
      onSuccess: (plan) => {
        if (plan.items.length === 0) return;
        cart.replace(plan.items);
        void navigate(routePaths.checkout, { state: reorderHandoffState(plan) });
      },
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <Button type="button" className="w-fit" disabled={reorder.isPending} onClick={start}>
        {reorder.isPending ? (
          <Loader2Icon className="animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcwIcon aria-hidden="true" />
        )}
        Reorder these items
      </Button>
      <p className="text-sm text-muted-foreground">
        We refill your cart with the same items and open checkout, where you see today&apos;s price
        before you place anything.
      </p>
      {nothingLeft ? (
        <Alert role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>
            None of the items from this order can be bought right now, so your cart was not changed.
          </AlertDescription>
        </Alert>
      ) : null}
      {reorder.isError ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription>
            {isRateLimited(reorder.error)
              ? rateLimitedMessage(reorder.error)
              : 'We could not prepare your reorder. Try again in a moment.'}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
