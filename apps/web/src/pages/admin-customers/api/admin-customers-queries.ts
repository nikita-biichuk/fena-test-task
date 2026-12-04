import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminCustomerListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the admin customers page. */
export const customerKeys = {
  all: ['admin', 'customers'] as const,
  list: (query: ListSearch) => [...customerKeys.all, 'list', query] as const,
};

/** Reads of the admin customers page. */
export const adminCustomerQueries = {
  /** One page of customers. The search, the filters, the sort and the page all go to the server. */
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
