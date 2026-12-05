import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import {
  adminRefundResponseSchema,
  refundKeys,
  type RefundSimulatedOutcome,
} from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { adminRefundErrorMessage } from '../model/messages';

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
    onSuccess: (_refund, outcome) =>
      toast.success(`Simulated ${outcome}`, {
        description: 'The worker finishes the refund shortly.',
      }),
    onError: (error) => toast.error(adminRefundErrorMessage(error)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
