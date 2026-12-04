import { useMutation } from '@tanstack/react-query';
import { loginLinkResponseSchema, type LoginLinkRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import type { AuthKind } from '@/entities/session';

/** Asks the API to email a login link. The answer is the same for known and unknown emails. */
export function useRequestLoginLink(kind: AuthKind) {
  return useMutation({
    mutationFn: (input: LoginLinkRequest) =>
      apiRequest(`/auth/${kind}/login-link`, {
        method: 'POST',
        body: input,
        parse: (data) => loginLinkResponseSchema.parse(data),
      }),
  });
}
