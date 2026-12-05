import type { AdminEmailSort } from '@fena-test-task/shared';

export const EMAIL_LIST = {
  sorts: ['failedAt', 'createdAt', 'attempts'] as const satisfies readonly AdminEmailSort[],
  defaultSort: 'failedAt',
  defaultDir: 'desc',
  filters: ['type'] as const,
} as const;
