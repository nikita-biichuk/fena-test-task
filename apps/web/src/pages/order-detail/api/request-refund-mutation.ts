import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IDEMPOTENCY_KEY_HEADER } from '@fena-test-task/shared';
import { orderKeys } from '@/entities/order';
import { refundKeys, refundResponseSchema } from '@/entities/refund';
import { apiRequest, isApiError } from '@/shared/api';

/**
 * Asks for a full refund of the order. Like paying, every request carries an Idempotency-Key. The
 * key is kept while the answer is unknown (the network dropped), so pressing the button again is
 * a retry of the same request and never a second refund; it is dropped once the server answered.
 * On success the order's refund in the cache is replaced by the answer, and the refund list and
 * the timeline are marked stale.
 */
export function useRequestRefund(orderId: string) {
  const queryClient = useQueryClient();
  const pendingKey = useRef<string | null>(null);

  return useMutation({
    mutationFn: () => {
      pendingKey.current ??= crypto.randomUUID();
      return apiRequest(`/orders/${orderId}/refund`, {
        method: 'POST',
        body: {},
        headers: { [IDEMPOTENCY_KEY_HEADER]: pendingKey.current },
        parse: (data) => refundResponseSchema.parse(data),
      });
    },
    onSuccess: ({ refund }) => {
      queryClient.setQueryData(refundKeys.order(orderId), { refund });
    },
    onSettled: (_data, error) => {
      // Only an unanswered request (no connection) may be retried with the same key.
      if (!isApiError(error, 'NETWORK_ERROR')) pendingKey.current = null;
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) });
    },
  });
}
