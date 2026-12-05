import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { SESSION_ENDED_MESSAGE, apiRequest, commonApiErrorMessage } from '@/shared/api';
import { loginPathFor, sessionKeys, type AuthKind } from '@/entities/session';
import { routePaths } from '@/shared/config';
import { toast } from '@/shared/ui/sonner';

/** Logs out; on failure the person stays logged in and can retry. */
export function useLogOut(kind: AuthKind) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => apiRequest('/auth/session', { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries();
      queryClient.setQueryData(sessionKeys.me(), { user: null });
      void navigate(kind === 'admin' ? loginPathFor('admin') : routePaths.storefront, {
        replace: true,
      });
    },
    onError: (error) =>
      toast.error(
        commonApiErrorMessage(error, {
          sessionEnded: SESSION_ENDED_MESSAGE,
          fallback: 'We could not log you out. Try again.',
        }),
      ),
  });
}
