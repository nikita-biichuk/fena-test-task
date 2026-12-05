import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminTransactionListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

const adminTransactionKeys = {
  list: (query: ListSearch) => ['admin', 'transactions', 'list', query] as const,
};

export const adminTransactionQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: adminTransactionKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/transactions?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminTransactionListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
