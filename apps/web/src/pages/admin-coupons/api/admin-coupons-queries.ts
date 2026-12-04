import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import { adminCouponDetailSchema, adminCouponListResponseSchema } from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import { listSearchString, type ListSearch } from '@/shared/lib/use-list-params';

/** Query keys of the admin coupons pages. */
export const couponKeys = {
  all: ['admin', 'coupons'] as const,
  list: (query: ListSearch) => [...couponKeys.all, 'list', query] as const,
  detail: (couponId: string) => [...couponKeys.all, 'detail', couponId] as const,
};

/** Reads the coupons and the audit log again, after a coupon changed. */
export function refreshCoupons(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: couponKeys.all });
  void queryClient.invalidateQueries({ queryKey: auditKeys.all });
}

/** Reads of the admin coupons pages. */
export const adminCouponQueries = {
  /** One page of coupons with their counts. */
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: couponKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/coupons?${listSearchString(query)}`, {
          signal,
          parse: (data) => adminCouponListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

  /** One coupon with the customers who hold it and its redemptions. */
  detail: (couponId: string) =>
    queryOptions({
      queryKey: couponKeys.detail(couponId),
      queryFn: ({ signal }) =>
        apiRequest(`/admin/coupons/${couponId}`, {
          signal,
          parse: (data) => adminCouponDetailSchema.parse(data),
        }),
    }),
};
