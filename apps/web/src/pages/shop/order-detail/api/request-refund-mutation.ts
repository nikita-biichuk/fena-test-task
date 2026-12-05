import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IDEMPOTENCY_KEY_HEADER } from '@fena-test-task/shared';
import { orderKeys } from '@/entities/order';
import { refundKeys, refundResponseSchema } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';

/** Requests a refund under an Idempotency-Key kept while the answer is unknown. */
export function useRequestRefund(orderId: string) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: () => {
      return apiRequest(`/orders/${orderId}/refund`, {
        method: 'POST',
        body: {},
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotency.key() },
        parse: (data) => refundResponseSchema.parse(data),
      });
    },
    onSuccess: ({ refund }) => {
      queryClient.setQueryData(refundKeys.order(orderId), { refund });
    },
    onSettled: (_data, error) => {
      idempotency.settle(error);
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) });
    },
  });
}
