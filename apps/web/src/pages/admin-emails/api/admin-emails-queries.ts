import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminEmailListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString } from '@/shared/lib/use-list-params';

/** Query keys of the failed emails page. */
export const adminEmailKeys = {
  all: ['admin', 'emails'] as const,
  list: (query: Record<string, string | number | undefined>) =>
    [...adminEmailKeys.all, 'list', query] as const,
};

/** Reads of the failed emails page: outbox rows with status `failed`. */
export const adminEmailQueries = {
  list: (query: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: adminEmailKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/emails?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminEmailListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
