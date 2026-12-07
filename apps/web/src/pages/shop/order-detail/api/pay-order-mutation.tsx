import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  type PayOrderRequest,
} from '@fena-test-task/shared';
import { orderKeys, orderQueries, payOrderResponseSchema } from '@/entities/order';
import { PAYMENT_FAILURE_LABELS, paymentKeys } from '@/entities/payment';
import { SupportLink } from '@/entities/support';
import { apiRequest, isApiError } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';
import { toast } from '@/shared/ui/sonner';
import { payErrorMessage } from '../model/messages';

// One id for every pay toast, so a later attempt replaces a failure instead of sitting next to the
// "Payment received" the page shows.
const PAY_TOAST_ID = 'pay-order';

/** Pays under an Idempotency-Key kept while the answer is unknown, so a retry never pays twice. */
export function usePayOrder(orderId: string, token: string | undefined) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();

  return useMutation({
    onMutate: () => {
      toast.dismiss(PAY_TOAST_ID);
    },
    mutationFn: (simulate: PayOrderRequest['simulate']) => {
      return apiRequest(`/orders/${orderId}/pay`, {
        method: 'POST',
        body: { simulate } satisfies PayOrderRequest,
        headers: {
          [IDEMPOTENCY_KEY_HEADER]: idempotency.key(simulate),
          ...(token ? { [ORDER_TOKEN_HEADER]: token } : {}),
        },
        parse: (data) => payOrderResponseSchema.parse(data),
      });
    },
    onSuccess: (result) => {
      queryClient.setQueryData(orderQueries.detail(orderId).queryKey, result.order);
      // A payment that went through is shown by the order itself, so only a failure needs a toast.
      if (result.outcome === 'failed') {
        toast.error(
          `Payment failed${result.reason ? `: ${PAYMENT_FAILURE_LABELS[result.reason]}` : ''}`,
          {
            id: PAY_TOAST_ID,
            description:
              'Your order is still open and nothing was charged. Try again before the time runs out.',
          },
        );
      }
    },
    onError: (error) =>
      toast.error(payErrorMessage(error), {
        id: PAY_TOAST_ID,
        ...(isApiError(error, 'ACCOUNT_SUSPENDED') ? { description: <SupportLink /> } : {}),
      }),
    onSettled: (_data, error) => {
      idempotency.settle(error);
      void queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) });
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
      void queryClient.invalidateQueries({ queryKey: paymentKeys.list() });
    },
  });
}
