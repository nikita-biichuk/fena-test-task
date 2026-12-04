import { useMutation } from '@tanstack/react-query';
import { customerLookupResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

/** Checks that a guest's email belongs to an existing customer and learns their currency and country. */
export function useLookupCustomer() {
  return useMutation({
    mutationFn: (email: string) =>
      apiRequest('/checkout/customer', {
        method: 'POST',
        body: { email },
        parse: (data) => customerLookupResponseSchema.parse(data),
      }),
  });
}
