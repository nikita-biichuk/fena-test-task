import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { ORDER_TOKEN_HEADER, type QuoteRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listPath } from '@/shared/lib/use-list-params';
import {
  orderListResponseSchema,
  orderSchema,
  orderTimelineResponseSchema,
  quoteSchema,
} from '../model/types';
import { remainingMs } from '@/shared/lib/time';
import { orderKeys } from './order-keys';

/** How often a pending order is read again, so its status and countdown stay true. */
const PENDING_REFETCH_MS = 5000;

/** How often it is read once the countdown is at zero and the order has not expired yet. */
const PAST_DEADLINE_REFETCH_MS = 1000;

/** How often the timeline is read again while it can still change (a payment, the email, the expiry). */
const TIMELINE_REFETCH_MS = 4000;

/** The last timeline entries after which nothing more is expected (a rejection ends it too: a new request restarts it). */
const TIMELINE_ENDINGS: ReadonlySet<string> = new Set([
  'confirmation_email_sent',
  'expired',
  'refunded',
  'refund_rejected',
]);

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
      refetchInterval: (query) => {
        const order = query.state.data;
        if (order?.status !== 'pending') return false;
        // Past the deadline the order is about to expire (the worker is a moment behind): look faster.
        const left = remainingMs(
          order.expiresAt,
          order.serverTime,
          query.state.dataUpdatedAt,
          Date.now(),
        );
        return left === 0 ? PAST_DEADLINE_REFETCH_MS : PENDING_REFETCH_MS;
      },
    }),

  /** The order's timeline, built by the server from audit rows. Same access as the order. */
  timeline: (orderId: string, token?: string) =>
    queryOptions({
      queryKey: orderKeys.timeline(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/orders/${orderId}/timeline`, {
          signal,
          ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
          parse: (data) => orderTimelineResponseSchema.parse(data),
        }),
      // Keep reading until the story has an ending the page can stop waiting for.
      refetchInterval: (query) => {
        const last = query.state.data?.entries.at(-1)?.kind;
        return last && TIMELINE_ENDINGS.has(last) ? false : TIMELINE_REFETCH_MS;
      },
    }),

  /** One page of the logged in customer's orders, newest first. No cursor is the first page. */
  list: (cursor?: string) =>
    queryOptions({
      queryKey: orderKeys.listPage(cursor),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/orders', { cursor }), {
          signal,
          parse: (data) => orderListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
