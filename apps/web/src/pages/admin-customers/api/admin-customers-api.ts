import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminCustomerListResponseSchema,
  adminCustomerResponseSchema,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString } from '@/shared/lib/use-list-params';

const customersKey = ['admin', 'customers'] as const;

/** Reads of the admin customers page. */
export const adminCustomerQueries = {
  /** One page of customers. The search, the filters, the sort and the page all go to the server. */
  list: (query: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: [...customersKey, 'list', query] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/customers?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminCustomerListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};

/** Edits a customer. The server refuses a country or currency change while an order is pending (409). */
export function useUpdateCustomer(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateCustomerRequest) =>
      apiRequest(`/admin/customers/${customerId}`, {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminCustomerResponseSchema.parse(data),
      }),
    // Refused or not, the row may have moved on (a pending order appeared or ended), so it is read again.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customersKey });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}
