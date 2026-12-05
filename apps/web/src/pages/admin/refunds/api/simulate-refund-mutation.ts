import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import {
  adminRefundResponseSchema,
  refundKeys,
  type RefundSimulatedOutcome,
} from '@/entities/refund';
import { apiRequest } from '@/shared/api';

/** Simulates a refund outcome, or retries a failed one; polls until it leaves `processing`. */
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
