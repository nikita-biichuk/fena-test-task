import { useMutation } from '@tanstack/react-query';
import { customerLookupResponseSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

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
