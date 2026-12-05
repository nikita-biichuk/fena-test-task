import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminTransactionListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the admin transactions list. */
export const adminTransactionKeys = {
  list: (query: ListSearch) => ['admin', 'transactions', 'list', query] as const,
};

/** Reads of the admin transactions list. */
export const adminTransactionQueries = {
  /** One page of payment attempts. */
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
