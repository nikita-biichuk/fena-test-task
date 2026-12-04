import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { paymentListResponseSchema } from '../model/types';
import { paymentKeys } from './payment-keys';

/** Reads of the payment entity. */
export const paymentQueries = {
  /** The logged in customer's payment attempts, newest first. */
  list: () =>
    queryOptions({
      queryKey: paymentKeys.list(),
      queryFn: ({ signal }) =>
        apiRequest('/payments', { signal, parse: (data) => paymentListResponseSchema.parse(data) }),
    }),
};
