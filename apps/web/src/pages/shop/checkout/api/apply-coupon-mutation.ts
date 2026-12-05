import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QuoteRequest } from '@fena-test-task/shared';
import { orderQueries } from '@/entities/order';

/** A good quote is cached under its request, so showing it costs no second call. */
export function useApplyCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: QuoteRequest) => queryClient.fetchQuery(orderQueries.quote(request)),
  });
}
