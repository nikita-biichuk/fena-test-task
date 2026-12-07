import { useState } from 'react';
import { BanIcon } from 'lucide-react';
import { SUSPENSION_REASON_MAX_LENGTH, type AdminCustomer } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldLabel } from '@/shared/ui/field';
import { Textarea } from '@/shared/ui/textarea';
import { useCustomerAction } from '../api/customer-actions-mutations';
import { customerActionErrorMessage } from '../model/messages';

/** Suspends an account with a required reason; the customer is logged out at once. */
export function SuspendCustomerDialog({ customer }: { customer: AdminCustomer }) {
  const [reason, setReason] = useState('');
  const action = useCustomerAction(customer.id);
  const dialog = useMutationDialog(action, () => setReason(''));
  const trimmed = reason.trim();
  const fieldId = `suspend-reason-${customer.id}`;

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button
          type="button"
          variant="warning-soft"
          size="sm"
          aria-label={`Suspend ${customer.name}`}
        >
          <BanIcon aria-hidden="true" />
          Suspend
        </Button>
      }
      title={`Suspend ${customer.name}?`}
      description="They are logged out at once and cannot log in, quote, order or pay. An order waiting for payment expires as usual and an open refund continues."
      confirmLabel="Suspend account"
      confirmDisabled={!trimmed}
      pending={action.isPending}
      onConfirm={() =>
        action.mutate({ kind: 'suspend', reason: trimmed }, { onSuccess: dialog.close })
      }
    >
      <Field>
        <FieldLabel htmlFor={fieldId}>Reason</FieldLabel>
        <Textarea
          id={fieldId}
          value={reason}
          maxLength={SUSPENSION_REASON_MAX_LENGTH}
          required
          aria-describedby={`${fieldId}-help`}
          onChange={(event) => setReason(event.target.value)}
        />
        <FieldDescription id={`${fieldId}-help`}>
          Required, kept on the account and in the audit log, {reason.length} of{' '}
          {SUSPENSION_REASON_MAX_LENGTH} characters. The customer does not see it.
        </FieldDescription>
      </Field>
      {action.isError ? <ErrorAlert>{customerActionErrorMessage(action.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
