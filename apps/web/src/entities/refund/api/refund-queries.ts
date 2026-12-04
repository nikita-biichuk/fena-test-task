import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import {
  adminRefundListResponseSchema,
  orderRefundResponseSchema,
  refundListResponseSchema,
} from '../model/types';
import { refundKeys, type AdminRefundParams } from './refund-keys';

/** How often a refund that is still moving is read again on the order page. */
const MOVING_REFETCH_MS = 5000;

/** How often the admin queue is read again while a refund in it is being processed. */
const QUEUE_PROCESSING_REFETCH_MS = 3000;

/** Reads of the refund entity. */
export const refundQueries = {
  /** The logged in customer's refund requests, newest first. */
  list: () =>
    queryOptions({
      queryKey: refundKeys.list(),
      queryFn: ({ signal }) =>
        apiRequest('/refunds', { signal, parse: (data) => refundListResponseSchema.parse(data) }),
    }),

  /** The refund of one of the customer's own orders, or `refund: null` when there is none. */
  forOrder: (orderId: string) =>
    queryOptions({
      queryKey: refundKeys.order(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/orders/${orderId}/refund`, {
          signal,
          parse: (data) => orderRefundResponseSchema.parse(data),
        }),
      // The page keeps itself true while the refund is on its way: requested, approved, processing.
      refetchInterval: (query) => {
        const status = query.state.data?.refund?.status;
        return status === 'requested' || status === 'approved' || status === 'processing'
          ? MOVING_REFETCH_MS
          : false;
      },
    }),

  /** One page of the admin refunds queue. Reads again while a refund is being processed. */
  admin: (params: AdminRefundParams) =>
    queryOptions({
      queryKey: refundKeys.admin(params),
      queryFn: ({ signal }) => {
        const query = new URLSearchParams({
          page: String(params.page),
          pageSize: String(params.pageSize),
          ...(params.status ? { status: params.status } : {}),
        });
        return apiRequest(`/admin/refunds?${query.toString()}`, {
          signal,
          parse: (data) => adminRefundListResponseSchema.parse(data),
        });
      },
      placeholderData: keepPreviousData,
      refetchInterval: (query) =>
        query.state.data?.refunds.some((refund) => refund.status === 'processing')
          ? QUEUE_PROCESSING_REFETCH_MS
          : false,
    }),
};
