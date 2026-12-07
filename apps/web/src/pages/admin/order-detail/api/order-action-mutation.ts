import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  IDEMPOTENCY_KEY_HEADER,
  adminOrderActionResponseSchema,
  type AdminOrderAction,
} from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { refundKeys } from '@/entities/refund';
import { apiRequest } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';
import { toast } from '@/shared/ui/sonner';
import { ORDER_ACTIONS } from '../model/order-actions';
import { adminOrderDetailKeys } from './admin-order-detail-queries';

/** One admin action on an order, sent under an Idempotency-Key kept until the answer is known. */
export function useOrderAction(orderId: string, action: AdminOrderAction) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();
  const { path, success } = ORDER_ACTIONS[action];

  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/orders/${orderId}/${path}`, {
        method: 'POST',
        body: {},
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotency.key() },
        parse: (data) => adminOrderActionResponseSchema.parse(data),
      }),
    onSuccess: () => toast.success(success.title, { description: success.description }),
    onSettled: (_data, error) => {
      idempotency.settle(error);
      // Also after a refusal: the order may have changed under the admin, so show it as it is.
      void queryClient.invalidateQueries({ queryKey: adminOrderDetailKeys.all });
      void queryClient.invalidateQueries({ queryKey: refundKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
