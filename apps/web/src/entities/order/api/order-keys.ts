import { pageKey } from '@/shared/lib/use-list-params';
import type { QuoteRequest } from '@fena-test-task/shared';

export const orderKeys = {
  all: ['orders'] as const,
  list: () => [...orderKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined, limit: number | undefined) =>
    [...orderKeys.list(), ...pageKey({ cursor, limit })] as const,
  detail: (orderId: string) => [...orderKeys.all, 'detail', orderId] as const,
  timeline: (orderId: string) => [...orderKeys.all, 'timeline', orderId] as const,
  quote: (request: QuoteRequest) => [...orderKeys.all, 'quote', request] as const,
};
