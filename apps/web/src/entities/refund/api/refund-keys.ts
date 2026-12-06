import type { AdminRefundFilter } from '../model/types';

export type AdminRefundParams = {
  status: AdminRefundFilter | undefined;
  cursor: string | undefined;
  limit: number;
};

export const refundKeys = {
  all: ['refunds'] as const,
  list: () => [...refundKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined, limit: number | undefined) =>
    [...refundKeys.list(), cursor ?? 'first', limit ?? 'default'] as const,
  order: (orderId: string) => [...refundKeys.all, 'order', orderId] as const,
  admin: (params: AdminRefundParams) => [...refundKeys.all, 'admin', params] as const,
};
