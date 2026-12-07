import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { REFUND_REASON_MAX_LENGTH } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Field, FieldDescription, FieldLabel } from '@/shared/ui/field';
import { Textarea } from '@/shared/ui/textarea';
import { useRejectRefund } from '../api/reject-refund-mutation';
import { adminRefundErrorMessage } from '../model/messages';

interface RejectRefundDialogProps {
  refundId: string;
  label: string;
}

/** Rejects a refund with a reason that is emailed to the customer and shown on their page. */
export function RejectRefundDialog({ refundId, label }: RejectRefundDialogProps) {
  const [reason, setReason] = useState('');
  const reject = useRejectRefund(refundId);
  const dialog = useMutationDialog(reject, () => setReason(''));
  const trimmed = reason.trim();

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button
          type="button"
          variant="destructive-soft"
          size="sm"
          aria-label={`Reject the refund for ${label}`}
        >
          <XIcon aria-hidden="true" />
          Reject
        </Button>
      }
      title={`Reject the refund for ${label}?`}
      description="The customer gets your reason by email, and the order stays paid. They may ask again."
      confirmLabel="Reject refund"
      confirmDisabled={!trimmed}
      pending={reject.isPending}
      onConfirm={() => reject.mutate(trimmed, { onSuccess: dialog.close })}
    >
      <Field>
        <FieldLabel htmlFor={`reject-reason-${refundId}`}>Reason for the customer</FieldLabel>
        <Textarea
          id={`reject-reason-${refundId}`}
          value={reason}
          maxLength={REFUND_REASON_MAX_LENGTH}
          required
          aria-describedby={`reject-reason-help-${refundId}`}
          onChange={(event) => setReason(event.target.value)}
        />
        <FieldDescription id={`reject-reason-help-${refundId}`}>
          Required, {reason.length} of {REFUND_REASON_MAX_LENGTH} characters.
        </FieldDescription>
      </Field>
      {reject.isError ? <ErrorAlert>{adminRefundErrorMessage(reject.error)}</ErrorAlert> : null}
    </ConfirmDialog>
  );
}
