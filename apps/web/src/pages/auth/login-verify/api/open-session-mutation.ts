import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { sessionKeys, sessionUserSchema, type AuthKind } from '@/entities/session';

/** Opens a session from a login token and seeds the `me` query, so the header updates at once. */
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
