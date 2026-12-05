import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { listPath } from '@/shared/lib/use-list-params';
import { paymentListResponseSchema } from '../model/types';
import { paymentKeys } from './payment-keys';

export const paymentQueries = {
  list: (cursor?: string) =>
    queryOptions({
      queryKey: paymentKeys.listPage(cursor),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/payments', { cursor }), {
          signal,
          parse: (data) => paymentListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
