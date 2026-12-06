import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCustomerResponseSchema } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { filterNameKeys } from '@/widgets/admin-layout';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { customerKeys } from './admin-customers-queries';

type Action = { kind: 'suspend'; reason: string } | { kind: 'unsuspend' } | { kind: 'delete' };

const SUCCESS: Record<Action['kind'], string> = {
  suspend: 'Customer suspended',
  unsuspend: 'Suspension lifted',
  delete: 'Customer deleted',
};

function request(customerId: string, action: Action) {
  const path = `/admin/customers/${customerId}`;
  const parse = (data: unknown) => adminCustomerResponseSchema.parse(data);
  if (action.kind === 'delete') return apiRequest(path, { method: 'DELETE', parse });
  return apiRequest(`${path}/${action.kind}`, {
    method: 'POST',
    body: action.kind === 'suspend' ? { reason: action.reason } : {},
    parse,
  });
}

/** Suspends, lifts a suspension or deletes one customer account; every one is audited on the server. */
export function useCustomerAction(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: Action) => request(customerId, action),
    onSuccess: (_answer, action) => toast.success(SUCCESS[action.kind]),
    // Refused or not, the row may have moved on, so read it and the audit log again.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
      void queryClient.invalidateQueries({ queryKey: filterNameKeys.kind('customer') });
    },
  });
}
