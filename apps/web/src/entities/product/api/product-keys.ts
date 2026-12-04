import type { Country } from '@fena-test-task/shared';

/** Query keys of the product entity. */
export const productKeys = {
  all: ['products'] as const,
  list: (country: Country) => [...productKeys.all, 'list', country] as const,
};
