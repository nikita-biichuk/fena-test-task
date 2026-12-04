import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { paymentListResponseSchema } from '../model/types';
import { paymentKeys } from './payment-keys';

/** Reads of the payment entity. */
export const paymentQueries = {
  /** One page (50) of the logged in customer's payment attempts, newest first. */
  list: (page = 1) =>
    queryOptions({
      queryKey: paymentKeys.listPage(page),
      queryFn: ({ signal }) =>
        apiRequest(page > 1 ? `/payments?page=${page}` : '/payments', {
          signal,
          parse: (data) => paymentListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
