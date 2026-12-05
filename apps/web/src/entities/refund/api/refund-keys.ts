import type { AdminRefundFilter } from '../model/types';

/** The admin queue page: a filter and the cursor of the page (none is the first). */
export type AdminRefundParams = {
  status: AdminRefundFilter | undefined;
  cursor: string | undefined;
  limit: number;
};

/** Query keys of the refund entity. */
export const refundKeys = {
  all: ['refunds'] as const,
  list: () => [...refundKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined) => [...refundKeys.list(), cursor ?? 'first'] as const,
  order: (orderId: string) => [...refundKeys.all, 'order', orderId] as const,
  admin: (params: AdminRefundParams) => [...refundKeys.all, 'admin', params] as const,
};
