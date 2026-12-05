export const AUDIT_LIST = {
  sorts: ['occurredAt'] as const,
  defaultSort: 'occurredAt',
  defaultDir: 'desc',
  filters: [
    'category',
    'outcome',
    'actorType',
    'actorId',
    'targetType',
    'targetId',
    'from',
    'to',
  ] as const,
} as const;
