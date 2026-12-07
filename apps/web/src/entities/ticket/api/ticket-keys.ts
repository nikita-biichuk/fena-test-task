import { pageKey, type PageRequest } from '@/shared/lib/list-search';
import type { AdminTicketFilter } from '../model/types';

export type AdminTicketParams = PageRequest & { status: AdminTicketFilter };

export const ticketKeys = {
  all: ['admin', 'tickets'] as const,
  counts: () => [...ticketKeys.all, 'counts'] as const,
  list: () => [...ticketKeys.all, 'list'] as const,
  listPage: (params: AdminTicketParams) =>
    [...ticketKeys.list(), params.status, ...pageKey(params)] as const,
  detail: (ticketId: string) => [...ticketKeys.all, 'detail', ticketId] as const,
};
