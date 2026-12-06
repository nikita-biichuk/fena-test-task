import { pageKey } from '@/shared/lib/use-list-params';
export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined, limit: number | undefined) =>
    [...paymentKeys.list(), ...pageKey({ cursor, limit })] as const,
};
