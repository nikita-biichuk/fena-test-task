import { queryOptions } from '@tanstack/react-query';
import { adminOrderDetailSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

export const adminOrderDetailKeys = {
  all: ['admin', 'orders'] as const,
  detail: (orderId: string) => ['admin', 'orders', 'detail', orderId] as const,
};

export const adminOrderDetailQueries = {
  detail: (orderId: string) =>
    queryOptions({
      queryKey: adminOrderDetailKeys.detail(orderId),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/orders/${orderId}`, {
          signal,
          parse: (data) => adminOrderDetailSchema.parse(data),
        }),
    }),
};
