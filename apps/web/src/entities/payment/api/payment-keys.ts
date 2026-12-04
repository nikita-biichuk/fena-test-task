/** Query keys of the payment entity. */
export const paymentKeys = {
  all: ['payments'] as const,
  list: () => [...paymentKeys.all, 'list'] as const,
  listPage: (page: number) => [...paymentKeys.list(), page] as const,
};
