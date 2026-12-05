import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import { adminRefundResponseSchema, refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';

export function useRejectRefund(refundId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      apiRequest(`/admin/refunds/${refundId}/reject`, {
        method: 'POST',
        body: { reason },
        parse: (data) => adminRefundResponseSchema.parse(data),
      }),
    onSuccess: () => toast.success('Refund rejected', { description: 'The customer is told why.' }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
