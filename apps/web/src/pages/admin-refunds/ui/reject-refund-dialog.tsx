import { useState } from 'react';
import { TriangleAlertIcon } from 'lucide-react';
import { REFUND_REASON_MAX_LENGTH } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogSubmit } from '@/shared/ui/dialog-submit';
import { Field, FieldDescription, FieldLabel } from '@/shared/ui/field';
import { Textarea } from '@/shared/ui/textarea';
import { useRejectRefund } from '../api/reject-refund-mutation';
import { adminRefundErrorMessage } from '../model/messages';

interface RejectRefundDialogProps {
  refundId: string;
  /** Names the refund for the dialog, such as "order 3F2A9C1B". */
  label: string;
}

/**
 * Reject with a required reason. The reason is emailed to the customer and shown on their refund
 * page, so the dialog says so. The reject button stays off until the reason has text.
 */
export function RejectRefundDialog({ refundId, label }: RejectRefundDialogProps) {
  const [reason, setReason] = useState('');
  const reject = useRejectRefund(refundId);
  const dialog = useMutationDialog(reject, () => setReason(''));
  const trimmed = reason.trim();

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`Reject the refund for ${label}`}
        >
          Reject
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (trimmed && !reject.isPending) {
              reject.mutate(trimmed, { onSuccess: dialog.close });
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Reject the refund for {label}?</DialogTitle>
            <DialogDescription>
              The customer gets your reason by email, and the order stays paid. They may ask again.
            </DialogDescription>
          </DialogHeader>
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
          {reject.isError ? (
            <Alert variant="destructive" role="alert">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertDescription>{adminRefundErrorMessage(reject.error)}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <DialogSubmit variant="destructive" disabled={!trimmed} pending={reject.isPending}>
              Reject refund
            </DialogSubmit>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
