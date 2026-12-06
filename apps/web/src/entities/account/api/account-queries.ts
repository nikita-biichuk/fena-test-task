import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from '@/shared/api';
import { accountOverviewSchema, accountResponseSchema } from '../model/types';
import { accountKeys } from './account-keys';

/** The Overview is read again while an order waits, so a countdown that ends shows the expiry. */
const PENDING_REFETCH_MS = 5000;

export const accountQueries = {
  profile: () =>
    queryOptions({
      queryKey: accountKeys.profile(),
      queryFn: ({ signal }) =>
        apiRequest('/account', { signal, parse: (data) => accountResponseSchema.parse(data) }),
    }),

  overview: () =>
    queryOptions({
      queryKey: accountKeys.overview(),
      queryFn: ({ signal }) =>
        apiRequest('/account/overview', {
          signal,
          parse: (data) => accountOverviewSchema.parse(data),
        }),
      // Orders, payments and refunds change it from other screens and from the admin, so the page
      // reads it again every visit; the cached answer shows meanwhile.
      staleTime: 0,
      refetchInterval: (query) =>
        query.state.data?.pendingOrders.length ? PENDING_REFETCH_MS : false,
    }),
};
