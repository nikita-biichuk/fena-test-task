import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { adminRefundResponseSchema } from '../model/types';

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
    onSettled: () => queryClient.invalidateQueries({ queryKey: refundKeys.all }),
  });
}
