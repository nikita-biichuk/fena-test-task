import { RotateCcwIcon } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useCart } from '@/entities/cart';
import { reorderHandoffState } from '@/entities/order';
import { routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Spinner } from '@/shared/ui/spinner';
import { useReorder } from '../api/reorder-mutation';

interface ReorderPanelProps {
  orderId: string;
  token: string | undefined;
  /** An expired order is reordered; one that was paid is bought again. */
  again?: boolean;
}

/** Refills the cart with what can still be bought. */
export function ReorderPanel({ orderId, token, again = false }: ReorderPanelProps) {
  const reorder = useReorder(orderId, token);
  const cart = useCart();
  const navigate = useNavigate();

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
        {reorder.isPending ? <Spinner /> : <RotateCcwIcon aria-hidden="true" />}
        {again ? 'Buy these items again' : 'Reorder these items'}
      </Button>
      <p className="text-sm text-muted-foreground">
        We refill your cart with the same items and open checkout, where you see today&apos;s price
        before you place anything.
      </p>
    </div>
  );
}
