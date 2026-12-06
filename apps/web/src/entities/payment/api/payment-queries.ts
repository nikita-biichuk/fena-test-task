import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { listPath, pageSearch, type PageRequest } from '@/shared/lib/list-search';
import { paymentListResponseSchema } from '../model/types';
import { paymentKeys } from './payment-keys';

export const paymentQueries = {
  list: (page: PageRequest = {}) =>
    queryOptions({
      queryKey: paymentKeys.listPage(page),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/payments', pageSearch(page)), {
          signal,
          parse: (data) => paymentListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};
