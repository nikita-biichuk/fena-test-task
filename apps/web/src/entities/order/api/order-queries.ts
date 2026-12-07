import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { ORDER_TOKEN_HEADER, type QuoteRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listPath, pageSearch, type PageRequest } from '@/shared/lib/list-search';
import {
  orderListResponseSchema,
  orderSchema,
  orderTimelineResponseSchema,
  quoteSchema,
} from '../model/types';
import { remainingMs } from '@/shared/lib/time';
import { orderKeys } from './order-keys';

const PENDING_REFETCH_MS = 5000;

/** Read once the countdown is at zero and the order has not expired yet. */
const PAST_DEADLINE_REFETCH_MS = 1000;

const TIMELINE_REFETCH_MS = 4000;

// A rejection ends the timeline too: a new request restarts it.
const TIMELINE_ENDINGS: ReadonlySet<string> = new Set([
  'confirmation_email_sent',
  'expired',
  'refunded',
  'refund_rejected',
]);

export const orderQueries = {
  /** The quote is a read even though it is sent as a POST. */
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

  /** A guest passes the private token from the link, a customer relies on the session. */
  detail: (orderId: string, token?: string) =>
    queryOptions({
      queryKey: orderKeys.detail(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/orders/${orderId}`, {
          signal,
          ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
          parse: (data) => orderSchema.parse(data),
        }),
      refetchInterval: (query) => {
        const order = query.state.data;
        if (order?.status !== 'pending') return false;
        // Past the deadline the order is about to expire (the worker lags a moment): look faster.
        const left = remainingMs(
          order.expiresAt,
          order.serverTime,
          query.state.dataUpdatedAt,
          Date.now(),
        );
        return left === 0 ? PAST_DEADLINE_REFETCH_MS : PENDING_REFETCH_MS;
      },
    }),

  timeline: (orderId: string, token?: string) =>
    queryOptions({
      queryKey: orderKeys.timeline(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/orders/${orderId}/timeline`, {
          signal,
          ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
          parse: (data) => orderTimelineResponseSchema.parse(data),
        }),
      refetchInterval: (query) => {
        const last = query.state.data?.entries.at(-1)?.kind;
        return last && TIMELINE_ENDINGS.has(last) ? false : TIMELINE_REFETCH_MS;
      },
    }),

  list: (page: PageRequest = {}) =>
    queryOptions({
      queryKey: orderKeys.listPage(page),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/orders', pageSearch(page)), {
          signal,
          parse: (data) => orderListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

  /**
   * The customer's orders newest first, a page at a time by cursor, for a picker that loads more as
   * the list is scrolled. A search matches the order number or a product name on the server, over
   * every order and not only the pages loaded so far.
   */
  choices: (search: string) =>
    infiniteQueryOptions({
      queryKey: orderKeys.choices(search),
      queryFn: ({ pageParam, signal }) =>
        apiRequest(listPath('/orders', { cursor: pageParam, search }), {
          signal,
          parse: (data) => orderListResponseSchema.parse(data),
        }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    }),
};
