import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import { adminRefundResponseSchema, refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';

/** Nothing is sent to the provider until an outcome is simulated. */
export function useApproveRefund(refundId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/refunds/${refundId}/approve`, {
        method: 'POST',
        body: {},
        parse: (data) => adminRefundResponseSchema.parse(data),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
