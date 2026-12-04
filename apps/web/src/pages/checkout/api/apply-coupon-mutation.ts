import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QuoteRequest } from '@fena-test-task/shared';
import { orderQueries } from '@/entities/order';

/**
 * Tries a coupon by asking for a quote with it. The server refuses with a specific reason when
 * the coupon cannot be used, and a good quote is cached under its request, so showing it costs
 * no second call.
 */
export function useApplyCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: QuoteRequest) => queryClient.fetchQuery(orderQueries.quote(request)),
  });
}
