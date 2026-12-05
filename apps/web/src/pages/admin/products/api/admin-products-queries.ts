import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminProductListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

export const adminProductKeys = {
  all: ['admin', 'products'] as const,
  list: (query: ListSearch) => [...adminProductKeys.all, 'list', query] as const,
};

export const adminProductQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: adminProductKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/products?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminProductListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
