import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminAuditListResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString } from '@/shared/lib/use-list-params';

/** Reads of the audit log page. */
export const adminAuditQueries = {
  /** One page of audit rows. The filters, the direction and the page go to the server. */
  list: (query: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: ['admin', 'audit', 'list', query] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/audit?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminAuditListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
