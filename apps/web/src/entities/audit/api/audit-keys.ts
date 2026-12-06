import type { ListSearch } from '@/shared/lib/list-search';

export const auditKeys = {
  all: ['admin', 'audit'] as const,
  list: (query: ListSearch) => [...auditKeys.all, 'list', query] as const,
};
