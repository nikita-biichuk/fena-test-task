import type { AdminRefundFilter } from '../model/types';

/** The admin queue page: a filter and a page number. */
export interface AdminRefundParams {
  status: AdminRefundFilter | undefined;
  page: number;
  pageSize: number;
}

/** Query keys of the refund entity. */
export const refundKeys = {
  all: ['refunds'] as const,
  list: () => [...refundKeys.all, 'list'] as const,
  listPage: (page: number) => [...refundKeys.list(), page] as const,
  order: (orderId: string) => [...refundKeys.all, 'order', orderId] as const,
  admin: (params: AdminRefundParams) => [...refundKeys.all, 'admin', params] as const,
};
