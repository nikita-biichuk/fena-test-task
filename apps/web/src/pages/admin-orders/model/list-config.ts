import type { AdminOrderSort, AdminTransactionSort } from '@fena-test-task/shared';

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

/** The URL state of the transactions list. `search` is the order ID. */
export const TRANSACTION_LIST = {
  sorts: ['createdAt', 'amountMinor', 'outcome'] as const satisfies readonly AdminTransactionSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['outcome'],
  filters: ['search', 'outcome', 'currency', 'from', 'to'] as const,
} as const;
