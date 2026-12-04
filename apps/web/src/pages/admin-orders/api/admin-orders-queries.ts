import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import {
  adminOrderDetailSchema,
  adminOrderListResponseSchema,
  adminTransactionListResponseSchema,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the admin orders and transactions pages. */
export const adminOrderKeys = {
  orders: ['admin', 'orders'] as const,
  list: (query: ListSearch) => [...adminOrderKeys.orders, 'list', query] as const,
  detail: (orderId: string) => [...adminOrderKeys.orders, 'detail', orderId] as const,
  transactions: (query: ListSearch) => ['admin', 'transactions', 'list', query] as const,
};

/** Reads of the admin orders and transactions pages. */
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

  /** One order with its payment attempts, refund and full timeline. */
  detail: (orderId: string) =>
    queryOptions({
      queryKey: adminOrderKeys.detail(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/orders/${orderId}`, {
          signal,
          parse: (data) => adminOrderDetailSchema.parse(data),
        }),
    }),

  /** One page of payment attempts. */
  transactions: (query: ListSearch) =>
    queryOptions({
      queryKey: adminOrderKeys.transactions(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/transactions?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminTransactionListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
