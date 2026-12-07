import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminEmailRetryAllResponseSchema,
  type AdminEmailRetryAllBody,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { adminEmailKeys } from './admin-emails-queries';

/** Retries the oldest failed emails of the current filter in one go, then reads the list again. */
export function useRetryAllEmails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminEmailRetryAllBody) =>
      apiRequest('/admin/emails/retry-all', {
        method: 'POST',
        body,
        parse: (data) => adminEmailRetryAllResponseSchema.parse(data),
      }),
    onSuccess: ({ retried, remaining }) =>
      toast.success(retried === 1 ? 'Queued 1 email again' : `Queued ${retried} emails again`, {
        description:
          remaining > 0
            ? `${remaining} more failed emails are left: retry all again to take the next batch.`
            : 'The worker sends them within a few seconds. Any that fail again come back here.',
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminEmailKeys.all }),
  });
}
