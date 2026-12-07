import { pageKey, type PageRequest } from '@/shared/lib/list-search';
import type { QuoteRequest } from '@fena-test-task/shared';

export const orderKeys = {
  all: ['orders'] as const,
  list: () => [...orderKeys.all, 'list'] as const,
  listPage: (page: PageRequest) => [...orderKeys.list(), ...pageKey(page)] as const,
  choices: (search: string) => [...orderKeys.list(), 'choices', search] as const,
  detail: (orderId: string) => [...orderKeys.all, 'detail', orderId] as const,
  timeline: (orderId: string) => [...orderKeys.all, 'timeline', orderId] as const,
  quotes: () => [...orderKeys.all, 'quote'] as const,
  quote: (request: QuoteRequest) => [...orderKeys.quotes(), request] as const,
};
