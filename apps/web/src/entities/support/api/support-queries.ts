import { queryOptions } from '@tanstack/react-query';
import { publicConfigSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

export const supportKeys = {
  all: ['support'] as const,
};

export const supportQueries = {
  /** The public settings; only the support address is in it today. */
  contact: () =>
    queryOptions({
      queryKey: supportKeys.all,
      queryFn: ({ signal }) =>
        apiRequest('/config', { signal, parse: (data) => publicConfigSchema.parse(data) }),
      // An address an admin just changed reaches a visitor within a minute, on their next page.
      staleTime: 60_000,
    }),
};
