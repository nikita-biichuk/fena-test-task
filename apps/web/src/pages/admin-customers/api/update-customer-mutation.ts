import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCustomerResponseSchema, type UpdateCustomerRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { customerKeys } from './admin-customers-queries';

/** Edits a customer. The server refuses a country or currency change while an order is pending (409). */
export function useUpdateCustomer(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateCustomerRequest) =>
      apiRequest(`/admin/customers/${customerId}`, {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminCustomerResponseSchema.parse(data),
      }),
    // Refused or not, the row may have moved on (a pending order appeared or ended), so it is read again.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
