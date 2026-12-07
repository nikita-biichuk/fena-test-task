import type { AdminProductSort } from '@fena-test-task/shared';

export const PRODUCT_LIST = {
  sorts: [
    'name',
    'inStock',
    'category',
    'updatedAt',
  ] as const satisfies readonly AdminProductSort[],
  defaultSort: 'name',
  defaultDir: 'asc',
  ascendingFirst: ['name', 'category'],
  filters: ['search', 'category', 'stock', 'id'] as const,
} as const;
