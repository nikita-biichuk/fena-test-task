import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  type PayOrderRequest,
} from '@fena-test-task/shared';
import { orderKeys, orderQueries, payOrderResponseSchema } from '@/entities/order';
import { paymentKeys } from '@/entities/payment';
import { apiRequest, isApiError } from '@/shared/api';

/**
 * Pays the order, or records a failed attempt (`simulate` picks the result). Every request carries
 * an Idempotency-Key. The key is kept while the answer is unknown (the network dropped), so
 * pressing the same button again is a retry of the same payment and never a second one; it is
 * dropped once the server answered. On success the order in the cache is replaced by the answer
 * and the timeline, the order list and My payments are marked stale.
 */
export function usePayOrder(orderId: string, token: string | undefined) {
  const queryClient = useQueryClient();
  const pending = useRef<{ simulate: PayOrderRequest['simulate']; key: string } | null>(null);

  return useMutation({
    mutationFn: (simulate: PayOrderRequest['simulate']) => {
      if (pending.current?.simulate !== simulate) {
        pending.current = { simulate, key: crypto.randomUUID() };
      }
      return apiRequest(`/orders/${orderId}/pay`, {
        method: 'POST',
        body: { simulate } satisfies PayOrderRequest,
        headers: {
          [IDEMPOTENCY_KEY_HEADER]: pending.current.key,
          ...(token ? { [ORDER_TOKEN_HEADER]: token } : {}),
        },
        parse: (data) => payOrderResponseSchema.parse(data),
      });
    },
    onSuccess: ({ order }) => {
      queryClient.setQueryData(orderQueries.detail(orderId).queryKey, order);
    },
    onSettled: (_data, error) => {
      // Only an unanswered request (no connection) may be retried with the same key.
      if (!isApiError(error, 'NETWORK_ERROR')) pending.current = null;
      void queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.list() });
    },
  });
}
