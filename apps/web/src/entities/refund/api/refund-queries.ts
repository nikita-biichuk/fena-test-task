import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { listPath, pageSearch, type PageRequest } from '@/shared/lib/use-list-params';
import {
  adminRefundListResponseSchema,
  orderRefundResponseSchema,
  refundListResponseSchema,
} from '../model/types';
import { isOpenRefund } from '../model/open-refund';
import { refundKeys, type AdminRefundParams } from './refund-keys';

const MOVING_REFETCH_MS = 5000;

const QUEUE_PROCESSING_REFETCH_MS = 3000;

export const refundQueries = {
  list: ({ cursor, limit }: PageRequest = {}) =>
    queryOptions({
      queryKey: refundKeys.listPage(cursor, limit),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/refunds', pageSearch({ cursor, limit })), {
          signal,
          parse: (data) => refundListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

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
        return status && isOpenRefund(status) ? MOVING_REFETCH_MS : false;
      },
    }),

  admin: (params: AdminRefundParams) =>
    queryOptions({
      queryKey: refundKeys.admin(params),
      queryFn: ({ signal }) => {
        return apiRequest(listPath('/admin/refunds', params), {
          signal,
          parse: (data) => adminRefundListResponseSchema.parse(data),
        });
      },
      placeholderData: keepPreviousData,
      refetchInterval: (query) =>
        query.state.data?.items.some((refund) => refund.status === 'processing')
          ? QUEUE_PROCESSING_REFETCH_MS
          : false,
    }),
};
