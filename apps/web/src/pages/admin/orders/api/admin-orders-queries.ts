import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminOrderListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the admin orders list. */
export const adminOrderKeys = {
  orders: ['admin', 'orders'] as const,
  list: (query: ListSearch) => [...adminOrderKeys.orders, 'list', query] as const,
};

/** Reads of the admin orders list. */
export const adminOrderQueries = {
  /** One page of orders. The filters, the sort and the page all go to the server. */
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: adminOrderKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/orders?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminOrderListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
