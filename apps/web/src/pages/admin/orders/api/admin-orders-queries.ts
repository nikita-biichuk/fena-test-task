import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminOrderListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listPath, withTimeZone, type ListSearch } from '@/shared/lib/list-search';

const adminOrderKeys = {
  orders: ['admin', 'orders'] as const,
  list: (query: ListSearch) => [...adminOrderKeys.orders, 'list', query] as const,
};

export const adminOrderQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: adminOrderKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/admin/orders', withTimeZone(query)), {
          signal,
          parse: (data) => adminOrderListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
