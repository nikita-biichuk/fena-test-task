import type { AdminOrderSort } from '@fena-test-task/shared';

/** `search` is the order ID or the customer email; the three ID filters come from links. */
export const ORDER_LIST = {
  sorts: [
    'createdAt',
    'totalMinor',
    'status',
    'currency',
  ] as const satisfies readonly AdminOrderSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['currency', 'status'],
  filters: [
    'search',
    'status',
    'currency',
    'from',
    'to',
    'customerId',
    'couponId',
    'productId',
  ] as const,
} as const;
