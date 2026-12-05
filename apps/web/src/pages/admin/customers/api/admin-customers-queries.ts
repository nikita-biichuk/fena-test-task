import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminCustomerListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

export const customerKeys = {
  all: ['admin', 'customers'] as const,
  list: (query: ListSearch) => [...customerKeys.all, 'list', query] as const,
};

export const adminCustomerQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: customerKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/customers?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminCustomerListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
