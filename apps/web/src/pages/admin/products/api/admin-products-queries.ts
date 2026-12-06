import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminProductListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listPath, type ListSearch } from '@/shared/lib/list-search';

export const adminProductKeys = {
  all: ['admin', 'products'] as const,
  list: (query: ListSearch) => [...adminProductKeys.all, 'list', query] as const,
};

export const adminProductQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: adminProductKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/admin/products', query), {
          signal,
          parse: (data) => adminProductListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
