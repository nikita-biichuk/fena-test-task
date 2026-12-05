import { RotateCcwIcon } from 'lucide-react';
import type { AdminTemplate } from '@fena-test-task/shared';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import { DialogActions } from '@/shared/ui/dialog-actions';
import { useResetTemplate } from '../api/reset-template-mutation';

interface ResetTemplateDialogProps {
  template: AdminTemplate;
  dirty: boolean;
}

export function ResetTemplateDialog({ template, dirty }: ResetTemplateDialogProps) {
  const reset = useResetTemplate(template.type);
  const dialog = useMutationDialog(reset);
  const nothingToReset = !template.isCustomized && !dirty;

  return (
    <Dialog open={dialog.open} onOpenChange={dialog.change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={nothingToReset}>
          <RotateCcwIcon aria-hidden="true" />
          Reset to default
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset this template to the default?</DialogTitle>
          <DialogDescription>
            The subject and body go back to the wording the shop shipped with. What is saved now is
            replaced, and the reset is recorded in the audit log with the text it replaced.
          </DialogDescription>
        </DialogHeader>
        {reset.isError ? (
          <ErrorAlert>The template could not be reset. Try again in a moment.</ErrorAlert>
        ) : null}
        <DialogActions
          cancelLabel="Keep my text"
          type="button"
          variant="destructive"
          pending={reset.isPending}
          onClick={() => reset.mutate(undefined, { onSuccess: dialog.close })}
        >
          Reset to default
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
