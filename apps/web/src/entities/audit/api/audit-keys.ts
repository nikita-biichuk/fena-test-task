import type { ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the audit log. */
export const auditKeys = {
  all: ['admin', 'audit'] as const,
  list: (query: ListSearch) => [...auditKeys.all, 'list', query] as const,
};
