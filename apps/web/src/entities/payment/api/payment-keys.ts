/** Query keys of the payment entity. */
export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  listPage: (cursor: string | undefined) => [...paymentKeys.list(), cursor ?? 'first'] as const,
};
