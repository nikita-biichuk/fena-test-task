import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminAuditListResponseSchema, auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Reads of the audit log page. */
export const adminAuditQueries = {
  /** One page of audit rows. The filters, the direction and the page go to the server. */
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: auditKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/audit?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminAuditListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
