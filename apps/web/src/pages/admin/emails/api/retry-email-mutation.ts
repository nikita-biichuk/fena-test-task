import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminEmailRetryResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { adminEmailKeys } from './admin-emails-queries';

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
    // Also when the retry was refused because the email already changed.
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminEmailKeys.all }),
  });
}
