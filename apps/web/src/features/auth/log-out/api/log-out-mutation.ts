import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { apiRequest } from '@/shared/api';
import { loginPathFor, sessionKeys, type AuthKind } from '@/entities/session';
import { routePaths } from '@/shared/config';

/**
 * If the request fails the person stays where they are, still logged in, and can try again: nobody
 * is shown as logged out while the session is still alive.
 */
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
  });
}
