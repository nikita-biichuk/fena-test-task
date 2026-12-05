import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminProductResponseSchema, type CreateProductRequest } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { adminProductKeys } from './admin-products-queries';

/** No `Idempotency-Key`: a double submit gets the 409 for the name. */
export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (product: CreateProductRequest) =>
      apiRequest('/admin/products', {
        method: 'POST',
        body: product,
        parse: (data) => adminProductResponseSchema.parse(data),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
      void queryClient.invalidateQueries({ queryKey: auditKeys.all });
    },
  });
}
