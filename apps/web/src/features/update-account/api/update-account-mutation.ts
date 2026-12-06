import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountResponseSchema, type UpdateAccountRequest } from '@fena-test-task/shared';
import { accountKeys } from '@/entities/account';
import { orderKeys } from '@/entities/order';
import { productKeys } from '@/entities/product';
import { sessionKeys } from '@/entities/session';
import { apiRequest } from '@/shared/api';

/** Saves the customer's own name, delivery country or currency, and re-reads everything priced by them. */
export function useUpdateAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateAccountRequest) =>
      apiRequest('/account', {
        method: 'PATCH',
        body: changes,
        parse: (data) => accountResponseSchema.parse(data),
      }),
    onSuccess: (answer) => {
      queryClient.setQueryData(accountKeys.profile(), answer);
      void queryClient.invalidateQueries({ queryKey: sessionKeys.me() });
      void queryClient.invalidateQueries({ queryKey: accountKeys.overview() });
      // Prices and VAT follow the customer's country and currency, so what was quoted or listed is stale.
      void queryClient.invalidateQueries({ queryKey: orderKeys.quotes() });
      void queryClient.invalidateQueries({ queryKey: productKeys.all });
    },
  });
}
