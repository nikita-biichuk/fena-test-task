import { RotateCcwIcon } from 'lucide-react';
import type { AdminTemplate } from '@fena-test-task/shared';
import { commonApiErrorMessage } from '@/shared/api';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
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
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button type="button" variant="outline" disabled={nothingToReset}>
          <RotateCcwIcon aria-hidden="true" />
          Reset to default
        </Button>
      }
      title="Reset this template to the default?"
      description="The subject and body go back to the wording the shop shipped with. What is saved now is replaced, and the reset is recorded in the audit log with the text it replaced."
      cancelLabel="Keep my text"
      confirmLabel="Reset to default"
      pending={reset.isPending}
      onConfirm={() => reset.mutate(undefined, { onSuccess: dialog.close })}
    >
      {reset.isError ? (
        <ErrorAlert>
          {commonApiErrorMessage(reset.error, {
            fallback: 'The template could not be reset. Try again in a moment.',
          })}
        </ErrorAlert>
      ) : null}
    </ConfirmDialog>
  );
}
