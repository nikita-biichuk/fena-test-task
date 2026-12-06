import { pageKey, type PageRequest } from '@/shared/lib/list-search';
import type { AdminRefundFilter } from '../model/types';

export type AdminRefundParams = {
  status: AdminRefundFilter | undefined;
  customerId?: string | undefined;
  orderId?: string | undefined;
  cursor: string | undefined;
  limit: number;
};

export const refundKeys = {
  all: ['refunds'] as const,
  list: () => [...refundKeys.all, 'list'] as const,
  listPage: (page: PageRequest) => [...refundKeys.list(), ...pageKey(page)] as const,
  order: (orderId: string) => [...refundKeys.all, 'order', orderId] as const,
  admin: (params: AdminRefundParams) => [...refundKeys.all, 'admin', params] as const,
};
