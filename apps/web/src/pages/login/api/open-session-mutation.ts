import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sessionUserSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { sessionKeys, type AuthKind } from '@/entities/session';

/**
 * Trades the token of a login link for a session. The API sets the cookie; on success the
 * logged in user goes straight into the `me` query, so the header updates with no extra request.
 */
export function useOpenSession(kind: AuthKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      apiRequest(`/auth/${kind}/session`, {
        method: 'POST',
        body: { token },
        parse: (data) => sessionUserSchema.parse(data),
      }),
    onSuccess: (user) => {
      // Nothing cached before login (a visitor's view) may be shown to the new user.
      queryClient.removeQueries();
      queryClient.setQueryData(sessionKeys.me(), { user });
    },
  });
}
