import { UserRoundCheckIcon } from 'lucide-react';
import { type AdminCustomer } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useCustomerAction } from '../api/customer-actions-mutations';
import { customerActionErrorMessage } from '../model/messages';

/** Lifts a suspension: the customer can ask for a login link and order again. */
export function UnsuspendCustomerDialog({ customer }: { customer: AdminCustomer }) {
  const action = useCustomerAction(customer.id);
  const dialog = useMutationDialog(action);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button
          type="button"
          variant="success-soft"
          size="sm"
          aria-label={`Unsuspend ${customer.name}`}
        >
          <UserRoundCheckIcon aria-hidden="true" />
          Unsuspend
        </Button>
      }
      title={`Lift the suspension of ${customer.name}?`}
      description={
        customer.suspensionReason
          ? `Suspended for: ${customer.suspensionReason}`
          : 'They will be able to log in and order again.'
      }
      confirmLabel="Lift suspension"
      confirmVariant="default"
      pending={action.isPending}
      onConfirm={() => action.mutate({ kind: 'unsuspend' }, { onSuccess: dialog.close })}
    >
      {action.isError ? <ErrorAlert>{customerActionErrorMessage(action.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
