import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCustomerResponseSchema, type UpdateCustomerRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { filterNameKeys } from '@/widgets/admin-layout';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { customerKeys } from './admin-customers-queries';

export function useUpdateCustomer(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateCustomerRequest) =>
      apiRequest(`/admin/customers/${customerId}`, {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminCustomerResponseSchema.parse(data),
      }),
    onSuccess: () => toast.success('Customer saved'),
    // Refused or not, the row may have moved on (a pending order came or went), so read it again.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
      void queryClient.invalidateQueries({ queryKey: filterNameKeys.kind('customer') });
    },
  });
}
