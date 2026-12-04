import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import {
  adminOrderDetailSchema,
  adminOrderListResponseSchema,
  adminTransactionListResponseSchema,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Reads of the admin orders and transactions pages. */
export const adminOrderQueries = {
  /** One page of orders. The filters, the sort and the page all go to the server. */
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: ['admin', 'orders', 'list', query] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/orders?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminOrderListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

  /** One order with its payment attempts, refund and full timeline. */
  detail: (orderId: string) =>
    queryOptions({
      queryKey: ['admin', 'orders', 'detail', orderId] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/orders/${orderId}`, {
          signal,
          parse: (data) => adminOrderDetailSchema.parse(data),
        }),
    }),

  /** One page of payment attempts. */
  transactions: (query: ListSearch) =>
    queryOptions({
      queryKey: ['admin', 'transactions', 'list', query] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/transactions?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminTransactionListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
