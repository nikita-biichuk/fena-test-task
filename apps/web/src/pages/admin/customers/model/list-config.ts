import type { AdminCustomerSort } from '@fena-test-task/shared';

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
  filters: ['search', 'status', 'country', 'currency', 'id'] as const,
} as const;
