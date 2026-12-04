import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { ORDER_TOKEN_HEADER, type QuoteRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { orderListResponseSchema, orderSchema, quoteSchema } from '../model/types';
import { orderKeys } from './order-keys';

/** How often a pending order is read again, so its status and countdown stay true. */
const PENDING_REFETCH_MS = 5000;

/** Reads of the order entity. */
export const orderQueries = {
  /** Prices a cart on the server. The quote is a read even though it is sent as a POST. */
  quote: (request: QuoteRequest) =>
    queryOptions({
      queryKey: orderKeys.quote(request),
      queryFn: ({ signal }) =>
        apiRequest('/orders/quote', {
          method: 'POST',
          body: request,
          signal,
          parse: (data) => quoteSchema.parse(data),
        }),
      // A price shown in checkout must be fresh, but the same cart is not asked for twice at once.
      staleTime: 5000,
      placeholderData: keepPreviousData,
    }),

  /** One order. A guest passes the private token from the link, a customer relies on the session. */
  detail: (orderId: string, token?: string) =>
    queryOptions({
      queryKey: orderKeys.detail(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/orders/${orderId}`, {
          signal,
          ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
          parse: (data) => orderSchema.parse(data),
        }),
      refetchInterval: (query) =>
        query.state.data?.status === 'pending' ? PENDING_REFETCH_MS : false,
    }),

  /** The logged in customer's orders, newest first. */
  list: () =>
    queryOptions({
      queryKey: orderKeys.list(),
      queryFn: ({ signal }) =>
        apiRequest('/orders', { signal, parse: (data) => orderListResponseSchema.parse(data) }),
    }),
};
