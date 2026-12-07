import { RotateCcwIcon } from 'lucide-react';
import type { AdminEmailRetryAllBody } from '@fena-test-task/shared';
import { commonApiErrorMessage } from '@/shared/api';
import { useMutationDialog } from '@/shared/lib/use-mutation-dialog';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { ErrorAlert } from '@/shared/ui/error-alert';
import { useRetryAllEmails } from '../api/retry-all-emails-mutation';

interface RetryAllDialogProps {
  /** The type filter of the list, so a filtered page retries only what it shows. */
  filter: AdminEmailRetryAllBody;
  /** What the filter reads like in a sentence, such as "login link". */
  scopeLabel?: string;
}

/** Sends up to 200 of the oldest failed emails again, after a confirm; it keeps each email's content. */
export function RetryAllDialog({ filter, scopeLabel }: RetryAllDialogProps) {
  const retryAll = useRetryAllEmails();
  const dialog = useMutationDialog(retryAll);

  return (
    <ConfirmDialog
      open={dialog.open}
      onOpenChange={dialog.change}
      trigger={
        <Button type="button" variant="outline">
          <RotateCcwIcon aria-hidden="true" />
          Retry all
        </Button>
      }
      title={scopeLabel ? `Retry all failed ${scopeLabel} emails?` : 'Retry all failed emails?'}
      description="Up to 200 of the oldest failed emails are queued again with the same content, and each one is recorded in the audit log. A login link that has expired will not work, whatever is resent. Emails to deleted accounts are skipped."
      confirmLabel="Retry all"
      confirmVariant="default"
      pending={retryAll.isPending}
      onConfirm={() => retryAll.mutate(filter, { onSuccess: dialog.close })}
    >
      {retryAll.isError ? (
        <ErrorAlert>
          {commonApiErrorMessage(retryAll.error, {
            fallback: 'The retry did not go through. Try again in a moment.',
          })}
        </ErrorAlert>
      ) : null}
    </ConfirmDialog>
  );
}
