import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { meResponseSchema } from '../model/types';
import { sessionKeys } from './session-keys';

/** Reads of the session entity. */
export const sessionQueries = {
  /** Who is logged in. `{ user: null }` for a visitor, which is an answer and not an error. */
  me: () =>
    queryOptions({
      queryKey: sessionKeys.me(),
      queryFn: ({ signal }) =>
        apiRequest('/auth/me', { signal, parse: (data) => meResponseSchema.parse(data) }),
      staleTime: 60_000,
    }),
};
