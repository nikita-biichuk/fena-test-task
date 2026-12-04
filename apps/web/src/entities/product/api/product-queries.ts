import { queryOptions } from '@tanstack/react-query';
import type { Country } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { productListResponseSchema } from '../model/types';
import { productKeys } from './product-keys';

/** Reads of the product entity. */
export const productQueries = {
  /**
   * Every product with its VAT inclusive price. The API gives a logged in customer their own
   * currency whatever `country` says, so the key only needs the guest's pick.
   */
  list: (country: Country) =>
    queryOptions({
      queryKey: productKeys.list(country),
      queryFn: ({ signal }) =>
        apiRequest(`/products?country=${country}`, {
          signal,
          parse: (data) => productListResponseSchema.parse(data),
        }),
      staleTime: 15_000,
    }),
};
