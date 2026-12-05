import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auditKeys } from '@/entities/audit';
import { adminRefundResponseSchema, refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { adminRefundErrorMessage } from '../model/messages';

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
    onSuccess: () =>
      toast.success('Refund approved', { description: 'Simulate an outcome to finish it.' }),
    onError: (error) => toast.error(adminRefundErrorMessage(error)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
