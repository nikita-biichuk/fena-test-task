import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IDEMPOTENCY_KEY_HEADER, type PlaceOrderRequest } from '@fena-test-task/shared';
import { orderKeys, orderQueries, placeOrderResponseSchema } from '@/entities/order';
import { sessionKeys } from '@/entities/session';
import { apiRequest, isApiError } from '@/shared/api';

/**
 * Places the order with the fingerprint of the quote the customer confirmed. Every attempt carries
 * an Idempotency-Key. The key is kept while the answer is unknown (the network dropped), so
 * pressing the button again retries the same order and never creates a second one; it is dropped
 * once the server answered, or when the request changed. On success the new order goes straight
 * into the cache and the order list is marked stale. When the customer's details changed
 * meanwhile (`CUSTOMER_CHANGED`), the session and every quote are refetched, so the page shows
 * the new region's prices.
 */
export function usePlaceOrder() {
  const queryClient = useQueryClient();
  const pending = useRef<{ body: string; key: string } | null>(null);

  return useMutation({
    mutationFn: (request: PlaceOrderRequest) => {
      const body = JSON.stringify(request);
      if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
      return apiRequest('/orders', {
        method: 'POST',
        body: request,
        headers: { [IDEMPOTENCY_KEY_HEADER]: pending.current.key },
        parse: (data) => placeOrderResponseSchema.parse(data),
      });
    },
    onSettled: (_data, error) => {
      // Only an unanswered request (no connection) may be retried with the same key.
      if (!isApiError(error, 'NETWORK_ERROR')) pending.current = null;
    },
    onSuccess: ({ order }) => {
      queryClient.setQueryData(orderQueries.detail(order.id).queryKey, order);
      void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
    },
    onError: (error) => {
      if (!isApiError(error, 'CUSTOMER_CHANGED')) return;
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: [...orderKeys.all, 'quote'] });
    },
  });
}
