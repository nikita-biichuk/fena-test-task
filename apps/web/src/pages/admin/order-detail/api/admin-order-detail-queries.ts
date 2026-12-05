import { queryOptions } from '@tanstack/react-query';
import { adminOrderDetailSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';

/** Query keys of the admin order detail. */
export const adminOrderDetailKeys = {
  detail: (orderId: string) => ['admin', 'orders', 'detail', orderId] as const,
};

/** Reads of the admin order detail. */
export const adminOrderDetailQueries = {
  /** One order with its payment attempts, refund and full timeline. */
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
