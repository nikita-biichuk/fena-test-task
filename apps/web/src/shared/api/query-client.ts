import { QueryClient } from '@tanstack/react-query';
import { isApiError } from './api-error';

/**
 * Creates the query client. A client error (4xx) is an answer, so it is never retried; a network
 * or server failure is retried once.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) =>
          failureCount < 1 && !(isApiError(error) && error.status >= 400 && error.status < 500),
      },
    },
  });
}
