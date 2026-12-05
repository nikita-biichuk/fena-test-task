import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  type PayOrderRequest,
} from '@fena-test-task/shared';
import { orderKeys, orderQueries, payOrderResponseSchema } from '@/entities/order';
import { paymentKeys } from '@/entities/payment';
import { apiRequest } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';

/**
 * Every request carries an Idempotency-Key. The key is kept while the answer is unknown (the
 * network dropped), so pressing the same button again is a retry of the same payment and never a
 * second one; it is dropped once the server answered.
 */
export function usePayOrder(orderId: string, token: string | undefined) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: (simulate: PayOrderRequest['simulate']) => {
      return apiRequest(`/orders/${orderId}/pay`, {
        method: 'POST',
        body: { simulate } satisfies PayOrderRequest,
        headers: {
          [IDEMPOTENCY_KEY_HEADER]: idempotency.key(simulate),
          ...(token ? { [ORDER_TOKEN_HEADER]: token } : {}),
        },
        parse: (data) => payOrderResponseSchema.parse(data),
      });
    },
    onSuccess: ({ order }) => {
      queryClient.setQueryData(orderQueries.detail(orderId).queryKey, order);
    },
    onSettled: (_data, error) => {
      idempotency.settle(error);
      void queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.list() });
    },
  });
}
