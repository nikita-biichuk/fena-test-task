import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminProductResponseSchema, type UpdateProductRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { filterNameKeys } from '@/widgets/admin-layout';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { adminProductKeys } from './admin-products-queries';

/** Stock is sent as the new absolute number. */
export function useUpdateProduct(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateProductRequest) =>
      apiRequest(`/admin/products/${productId}`, {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminProductResponseSchema.parse(data),
      }),
    onSuccess: () => toast.success('Product saved'),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
      void queryClient.invalidateQueries({ queryKey: filterNameKeys.kind('product') });
    },
  });
}
