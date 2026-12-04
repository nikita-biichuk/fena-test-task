import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refundKeys, type RefundSimulatedOutcome } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { adminRefundResponseSchema } from '../model/types';

/**
 * Simulate refund success or failure on an approved refund, or on one whose attempt failed (the
 * same two buttons retry it). The worker finishes the refund, so the list is read again until it
 * has left `processing`.
 */
export function useSimulateRefund(refundId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (outcome: RefundSimulatedOutcome) =>
      apiRequest(`/admin/refunds/${refundId}/simulate`, {
        method: 'POST',
        body: { outcome },
        parse: (data) => adminRefundResponseSchema.parse(data),
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: refundKeys.all }),
  });
}
