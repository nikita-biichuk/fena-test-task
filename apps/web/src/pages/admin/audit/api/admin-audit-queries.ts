import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminAuditListResponseSchema, auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

export const adminAuditQueries = {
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
