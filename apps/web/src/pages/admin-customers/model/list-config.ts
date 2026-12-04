import type { AdminCustomerSort } from '@fena-test-task/shared';

/** The URL state of the customers list. */
export const CUSTOMER_LIST = {
  sorts: [
    'name',
    'email',
    'createdAt',
    'completedOrdersCount',
    'abandonedOrdersCount',
  ] as const satisfies readonly AdminCustomerSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['name', 'email'],
  filters: ['search', 'country', 'currency'] as const,
} as const;
