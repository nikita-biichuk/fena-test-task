import { RotateCcwIcon, TriangleAlertIcon } from 'lucide-react';
import type { AdminTemplate } from '@fena-test-task/shared';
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
import { useResetTemplate } from '../api/reset-template-mutation';

interface ResetTemplateDialogProps {
  template: AdminTemplate;
  /** True when the editor holds text that is not saved. */
  dirty: boolean;
}

/** "Reset to default" with a confirmation: it replaces the saved subject and body with the default wording. */
export function ResetTemplateDialog({ template, dirty }: ResetTemplateDialogProps) {
  const reset = useResetTemplate(template.type);
  const dialog = useMutationDialog(reset);
  // Nothing to reset when the saved text already is the default and the editor has no unsaved edits.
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
          <Alert variant="destructive" role="alert">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>
              The template could not be reset. Try again in a moment.
            </AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Keep my text
            </Button>
          </DialogClose>
          <DialogSubmit
            type="button"
            variant="destructive"
            pending={reset.isPending}
            onClick={() => reset.mutate(undefined, { onSuccess: dialog.close })}
          >
            Reset to default
          </DialogSubmit>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
