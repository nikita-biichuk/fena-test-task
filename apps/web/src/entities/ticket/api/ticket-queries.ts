import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { listPath, pageSearch } from '@/shared/lib/list-search';
import {
  adminTicketCountsSchema,
  adminTicketListResponseSchema,
  adminTicketResponseSchema,
} from '../model/types';
import { ticketKeys, type AdminTicketParams } from './ticket-keys';

const COUNTS_REFETCH_MS = 30_000;

export const ticketQueries = {
  /** The open count the nav badge and the dashboard share; it follows new tickets without a reload. */
  counts: () =>
    queryOptions({
      queryKey: ticketKeys.counts(),
      queryFn: ({ signal }) =>
        apiRequest('/admin/tickets/counts', {
          signal,
          parse: (data) => adminTicketCountsSchema.parse(data),
        }),
      refetchInterval: COUNTS_REFETCH_MS,
    }),

  list: (params: AdminTicketParams) =>
    queryOptions({
      queryKey: ticketKeys.listPage(params),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/admin/tickets', { status: params.status, ...pageSearch(params) }), {
          signal,
          parse: (data) => adminTicketListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

  detail: (ticketId: string) =>
    queryOptions({
      queryKey: ticketKeys.detail(ticketId),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/tickets/${ticketId}`, {
          signal,
          parse: (data) => adminTicketResponseSchema.parse(data),
        }),
    }),
};
