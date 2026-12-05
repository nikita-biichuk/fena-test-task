import { useMutation } from '@tanstack/react-query';
import { ORDER_TOKEN_HEADER } from '@fena-test-task/shared';
import { reorderResponseSchema } from '@/entities/order';
import { SESSION_ENDED_MESSAGE, apiRequest, commonApiErrorMessage } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';

/** Nothing is ordered: checkout quotes the cart fresh. */
export function useReorder(orderId: string, token: string | undefined) {
  return useMutation({
    mutationFn: () =>
      apiRequest(`/orders/${orderId}/reorder`, {
        method: 'POST',
        ...(token ? { headers: { [ORDER_TOKEN_HEADER]: token } } : {}),
        parse: (data) => reorderResponseSchema.parse(data),
      }),
    onSuccess: (plan) => {
      if (plan.items.length === 0) {
        toast.warning('Nothing to reorder', {
          description:
            'None of the items from this order can be bought right now, so your cart was not changed.',
        });
      }
    },
    onError: (error) =>
      toast.error(
        commonApiErrorMessage(error, {
          sessionEnded: SESSION_ENDED_MESSAGE,
          fallback: 'We could not prepare your reorder. Try again in a moment.',
        }),
      ),
  });
}
