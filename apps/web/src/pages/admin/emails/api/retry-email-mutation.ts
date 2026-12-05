import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminEmailRetryResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { adminEmailKeys } from './admin-emails-queries';

/**
 * The list is read again afterwards, so a row that is no longer failed disappears, also when the
 * retry was refused because it already changed.
 */
export function useRetryEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (emailId: string) =>
      apiRequest(`/admin/emails/${emailId}/retry`, {
        method: 'POST',
        body: {},
        parse: (data) => adminEmailRetryResponseSchema.parse(data),
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminEmailKeys.all }),
  });
}
