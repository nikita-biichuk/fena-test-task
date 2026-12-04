import { useMutation, useQueryClient } from '@tanstack/react-query';
import { refundKeys } from '@/entities/refund';
import { adminRefundResponseSchema } from '../model/types';
import { apiRequest } from '@/shared/api';

/** Approves a requested refund. Nothing is sent to the provider until an outcome is simulated. */
export function useApproveRefund(refundId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/refunds/${refundId}/approve`, {
        method: 'POST',
        body: {},
        parse: (data) => adminRefundResponseSchema.parse(data),
      }),
    // A refused action (the refund moved on) also leaves the list stale, so it is read again.
    onSettled: () => queryClient.invalidateQueries({ queryKey: refundKeys.all }),
  });
}
