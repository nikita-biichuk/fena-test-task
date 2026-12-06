import { pageKey, type PageRequest } from '@/shared/lib/list-search';
export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  listPage: (page: PageRequest) => [...paymentKeys.list(), ...pageKey(page)] as const,
};
