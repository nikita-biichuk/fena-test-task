import type { AdminTransactionSort } from '@fena-test-task/shared';

/** The URL state of the transactions list. `search` is the order ID. */
export const TRANSACTION_LIST = {
  sorts: ['createdAt', 'amountMinor', 'outcome'] as const satisfies readonly AdminTransactionSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['outcome'],
  filters: ['search', 'outcome', 'currency', 'from', 'to'] as const,
} as const;
