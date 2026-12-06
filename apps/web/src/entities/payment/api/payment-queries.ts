import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { listPath, pageSearch, type PageRequest } from '@/shared/lib/use-list-params';
import { paymentListResponseSchema } from '../model/types';
import { paymentKeys } from './payment-keys';

export const paymentQueries = {
  list: ({ cursor, limit }: PageRequest = {}) =>
    queryOptions({
      queryKey: paymentKeys.listPage(cursor, limit),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/payments', pageSearch({ cursor, limit })), {
          signal,
          parse: (data) => paymentListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
