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
  onConfirm: () => void;
  pending: boolean;
  isError: boolean;
  error: unknown;
  total: string;
}

export function RequestRefundDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  isError,
  error,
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
        {isError ? <ErrorAlert>{refundErrorMessage(error)}</ErrorAlert> : null}
        <DialogActions
          cancelLabel={isError ? 'Close' : 'Cancel'}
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
