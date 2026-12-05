import type { QuoteRequest } from '@fena-test-task/shared';

/** Query keys of the order entity. */
export const orderKeys = {
  all: ['orders'] as const,
  list: () => [...orderKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined) => [...orderKeys.list(), cursor ?? 'first'] as const,
  detail: (orderId: string) => [...orderKeys.all, 'detail', orderId] as const,
  timeline: (orderId: string) => [...orderKeys.all, 'timeline', orderId] as const,
  quote: (request: QuoteRequest) => [...orderKeys.all, 'quote', request] as const,
};
