import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { adminAuditListResponseSchema, auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { listPath, withTimeZone, type ListSearch } from '@/shared/lib/list-search';

export const adminAuditQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: auditKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/admin/audit', withTimeZone(query)), {
          signal,
          parse: (data) => adminAuditListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
