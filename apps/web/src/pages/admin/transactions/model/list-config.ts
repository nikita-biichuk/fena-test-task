import type { AdminTransactionSort } from '@fena-test-task/shared';

/** `search` is the order ID prefix; `orderId` and `customerId` come from links. */
export const TRANSACTION_LIST = {
  sorts: ['createdAt', 'amountMinor', 'outcome'] as const satisfies readonly AdminTransactionSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['outcome'],
  filters: ['search', 'outcome', 'currency', 'from', 'to', 'customerId', 'orderId'] as const,
} as const;
