import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminProductListResponseSchema,
  adminProductResponseSchema,
  type UpdateProductRequest,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString } from '@/shared/lib/use-list-params';

const productsKey = ['admin', 'products'] as const;

/** Reads of the admin products page. */
export const adminProductQueries = {
  /** One page of products with the units pending orders hold. */
  list: (query: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: [...productsKey, 'list', query] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/products?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminProductListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),
};

/** Edits a product. Stock is sent as the new absolute number. */
export function useUpdateProduct(productId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateProductRequest) =>
      apiRequest(`/admin/products/${productId}`, {
        method: 'PATCH',
        body: changes,
        parse: (data) => adminProductResponseSchema.parse(data),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: productsKey });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}
