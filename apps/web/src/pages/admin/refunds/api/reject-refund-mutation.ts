import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import { adminRefundResponseSchema, refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';

/** Rejects a requested refund. The reason is required and is emailed to the customer. */
export function useRejectRefund(refundId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      apiRequest(`/admin/refunds/${refundId}/reject`, {
        method: 'POST',
        body: { reason },
        parse: (data) => adminRefundResponseSchema.parse(data),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
