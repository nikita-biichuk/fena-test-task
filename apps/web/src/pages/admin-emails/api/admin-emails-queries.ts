import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminEmailListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the failed emails page. */
export const adminEmailKeys = {
  all: ['admin', 'emails'] as const,
  list: (query: ListSearch) => [...adminEmailKeys.all, 'list', query] as const,
};

/** Reads of the failed emails page: outbox rows with status `failed`. */
export const adminEmailQueries = {
  list: (query: ListSearch) =>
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
