import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PlaceOrderRequest } from '@fena-test-task/shared';
import { orderKeys, orderQueries, placeOrderResponseSchema } from '@/entities/order';
import { apiRequest } from '@/shared/api';

/**
 * Places the order with the fingerprint of the quote the customer confirmed. On success the new
 * order goes straight into the cache and the order list is marked stale.
 */
export function usePlaceOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: PlaceOrderRequest) =>
      apiRequest('/orders', {
        method: 'POST',
        body: request,
        parse: (data) => placeOrderResponseSchema.parse(data),
      }),
    onSuccess: ({ order }) => {
      queryClient.setQueryData(orderQueries.detail(order.id).queryKey, order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
    },
  });
}
