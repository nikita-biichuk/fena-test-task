import { Trash2Icon } from 'lucide-react';
import { type AdminCustomer } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useCustomerAction } from '../api/customer-actions-mutations';
import { customerActionErrorMessage } from '../model/messages';

/** Anonymises an account. It is refused while an order waits for payment or a refund is open. */
export function DeleteCustomerDialog({ customer }: { customer: AdminCustomer }) {
  const action = useCustomerAction(customer.id);
  const dialog = useMutationDialog(action);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button
          type="button"
          variant="destructive-soft"
          size="sm"
          aria-label={`Delete ${customer.name}`}
        >
          <Trash2Icon aria-hidden="true" />
          Delete
        </Button>
      }
      title={`Delete ${customer.name}?`}
      description="The name and email are replaced for good, every session ends and the coupons are removed. Orders, payments, refunds and their amounts stay for the books. This cannot be undone."
      confirmLabel="Delete account"
      pending={action.isPending}
      onConfirm={() => action.mutate({ kind: 'delete' }, { onSuccess: dialog.close })}
    >
      {action.isError ? <ErrorAlert>{customerActionErrorMessage(action.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
