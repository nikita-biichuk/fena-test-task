import type { LucideIcon } from 'lucide-react';
import type { AdminOrderAction } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useOrderAction } from '../api/order-action-mutation';
import { orderActionErrorMessage } from '../model/messages';
import { ORDER_ACTIONS } from '../model/order-actions';

interface OrderActionDialogProps {
  orderId: string;
  action: AdminOrderAction;
  icon: LucideIcon;
}

/** A button that asks first; the failure shows inside the open dialog, the result as a toast. */
export function OrderActionDialog({ orderId, action, icon: Icon }: OrderActionDialogProps) {
  const copy = ORDER_ACTIONS[action];
  const mutation = useOrderAction(orderId, action);
  const dialog = useMutationDialog(mutation);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={
            copy.destructive ? 'w-full justify-start text-destructive' : 'w-full justify-start'
          }
        >
          <Icon aria-hidden="true" />
          {copy.button}
        </Button>
      }
      title={copy.title}
      description={copy.description}
      cancelLabel={copy.cancel}
      confirmLabel={copy.confirm}
      confirmVariant={copy.destructive ? 'destructive' : 'default'}
      pending={mutation.isPending}
      onConfirm={() => mutation.mutate(undefined, { onSuccess: dialog.close })}
    >
      {mutation.isError ? <ErrorAlert>{orderActionErrorMessage(mutation.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
