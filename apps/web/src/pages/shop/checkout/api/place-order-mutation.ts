import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IDEMPOTENCY_KEY_HEADER, type PlaceOrderRequest } from '@fena-test-task/shared';
import { orderKeys, orderQueries, placeOrderResponseSchema } from '@/entities/order';
import { sessionKeys, useShopper } from '@/entities/session';
import { apiRequest, isApiError } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';

/** Places the order under an Idempotency-Key that survives a dropped answer. */
export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();
  const shopper = useShopper();

  return useMutation({
    mutationFn: (request: PlaceOrderRequest) => {
      return apiRequest('/orders', {
        method: 'POST',
        body: request,
        // The key is kept while the answer is unknown, so pressing again retries the same order.
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotency.key(JSON.stringify(request)) },
        parse: (data) => placeOrderResponseSchema.parse(data),
      });
    },
    onSettled: (_data, error) => {
      idempotency.settle(error);
    },
    onSuccess: ({ order }) => {
      // The account's region is now known: the header and the next product page must not go back to
      // the guest's earlier pick (a no-op for a logged in customer).
      shopper.chooseRegion(order.country);
      queryClient.setQueryData(orderQueries.detail(order.id).queryKey, order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
    },
    onError: (error) => {
      if (!isApiError(error, 'CUSTOMER_CHANGED')) return;
      // The customer's region changed meanwhile, so the page must show the new region's prices.
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: orderKeys.quotes() });
    },
  });
}
