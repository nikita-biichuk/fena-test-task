import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { DeleteAccountRequest } from '@fena-test-task/shared';
import { sessionKeys } from '@/entities/session';
import { apiRequest } from '@/shared/api';
import { routePaths } from '@/shared/config';
import { toast } from '@/shared/ui/sonner';

/** Deletes the logged in account; the server ends the session, so the page forgets the customer too. */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (request: DeleteAccountRequest) =>
      apiRequest('/account', { method: 'DELETE', body: request }),
    // The page is gone by the time the answer lands, so the toast is said here and not by the caller.
    onSuccess: () => {
      // The session query is updated in place and not removed: the header watches it and would
      // keep showing the deleted customer, since nothing makes it read the cache again.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKeys.all[0] });
      queryClient.setQueryData(sessionKeys.me(), { user: null });
      void navigate(routePaths.storefront, { replace: true });
      toast.success('Your account was deleted', {
        description: 'Your name and email were removed. Past orders stay without them.',
      });
    },
  });
}
