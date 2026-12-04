import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import {
  adminRefundResponseSchema,
  refundKeys,
  type RefundSimulatedOutcome,
} from '@/entities/refund';
import { apiRequest } from '@/shared/api';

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
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
