import { ErrorAlert } from '@/shared/ui/error-alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { DialogActions } from '@/shared/ui/dialog-actions';
import { refundErrorMessage } from '../model/messages';

interface RequestRefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sends the request. */
  onConfirm: () => void;
  pending: boolean;
  /** The error of the last attempt, if it failed. */
  failure: { error: unknown } | null;
  /** The full order total, formatted, which is what a refund returns. */
  total: string;
}

/** Asks the customer to confirm a full refund request. */
export function RequestRefundDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  failure,
  total,
}: RequestRefundDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request a full refund?</DialogTitle>
          <DialogDescription>
            You are asking for the full {total} of this order back. We review every request, and the
            order stays as it is until the refund is approved and completed. Refunds are not
            partial.
          </DialogDescription>
        </DialogHeader>
        {failure ? <ErrorAlert>{refundErrorMessage(failure.error)}</ErrorAlert> : null}
        <DialogActions
          cancelLabel={failure ? 'Close' : 'Cancel'}
          type="button"
          pending={pending}
          onClick={onConfirm}
        >
          Request refund
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
