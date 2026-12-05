import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminEmailRetryResponseSchema } from '@fena-test-task/shared';
import { apiRequest, isApiError } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { adminEmailKeys } from './admin-emails-queries';

function retryErrorMessage(error: unknown): string {
  if (isApiError(error, 'CONFLICT')) {
    return 'This email is not failed any more, so there was nothing to retry. The list was refreshed.';
  }
  if (isApiError(error) && error.status === 404) return 'This email no longer exists.';
  return 'The retry did not go through. Try again in a moment.';
}

/** Retries a failed email, then reads the list again. */
export function useRetryEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (emailId: string) =>
      apiRequest(`/admin/emails/${emailId}/retry`, {
        method: 'POST',
        body: {},
        parse: (data) => adminEmailRetryResponseSchema.parse(data),
      }),
    onSuccess: () =>
      toast.success('Queued again', {
        description:
          'The worker sends it within a few seconds. If it fails again it comes back here.',
      }),
    onError: (error) => toast.error(retryErrorMessage(error)),
    // Also when the retry was refused because the email already changed.
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminEmailKeys.all }),
  });
}
