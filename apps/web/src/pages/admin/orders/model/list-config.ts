import type { AdminOrderSort } from '@fena-test-task/shared';

/** The URL state of the orders list. `search` is the order ID or the customer email. */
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
  filters: ['search', 'status', 'currency', 'from', 'to'] as const,
} as const;
