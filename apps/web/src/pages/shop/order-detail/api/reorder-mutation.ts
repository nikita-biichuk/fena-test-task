import { useMutation } from '@tanstack/react-query';
import { ORDER_TOKEN_HEADER } from '@fena-test-task/shared';
import { reorderResponseSchema } from '@/entities/order';
import { apiRequest } from '@/shared/api';

/** Nothing is ordered: checkout quotes the cart fresh. */
export function useReorder(orderId: string, token: string | undefined) {
  return useMutation({
    mutationFn: () =>
      apiRequest(`/orders/${orderId}/reorder`, {
        method: 'POST',
        ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
        parse: (data) => reorderResponseSchema.parse(data),
      }),
  });
}
