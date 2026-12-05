import type { AdminEmailSort } from '@fena-test-task/shared';

/** The URL state of the failed emails list. */
export const EMAIL_LIST = {
  sorts: ['failedAt', 'createdAt', 'attempts'] as const satisfies readonly AdminEmailSort[],
  defaultSort: 'failedAt',
  defaultDir: 'desc',
  filters: ['type'] as const,
} as const;
