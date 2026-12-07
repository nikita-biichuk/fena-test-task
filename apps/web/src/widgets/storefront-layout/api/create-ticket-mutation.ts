import { useMutation } from '@tanstack/react-query';
import {
  IDEMPOTENCY_KEY_HEADER,
  createTicketResponseSchema,
  type CreateTicketRequest,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { useIdempotencyKey } from '@/shared/lib/use-idempotency-key';

/**
 * Sends a ticket under an Idempotency-Key kept while the answer is unknown (a double click or a
 * retry saves one ticket). A changed message is a new request, so it gets a new key.
 */
export function useCreateTicket() {
  const idempotency = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: CreateTicketRequest) =>
      apiRequest('/tickets', {
        method: 'POST',
        body,
        headers: { [IDEMPOTENCY_KEY_HEADER]: idempotency.key(JSON.stringify(body)) },
        parse: (data) => createTicketResponseSchema.parse(data),
      }),
    onSettled: (_data, error) => idempotency.settle(error),
  });
}
