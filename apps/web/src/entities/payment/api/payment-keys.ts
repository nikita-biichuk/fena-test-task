export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined, limit: number | undefined) =>
    [...paymentKeys.list(), cursor ?? 'first', limit ?? 'default'] as const,
};
