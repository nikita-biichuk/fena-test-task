import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import {
  adminCouponDetailSchema,
  adminCouponListResponseSchema,
  adminCouponRedemptionListResponseSchema,
} from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { filterNameKeys } from '@/widgets/admin-layout';
import { apiRequest } from '@/shared/api';
import {
  listPath,
  pageKey,
  pageSearch,
  type ListSearch,
  type PageRequest,
} from '@/shared/lib/list-search';

const couponKeys = {
  all: ['admin', 'coupons'] as const,
  list: (query: ListSearch) => [...couponKeys.all, 'list', query] as const,
  detail: (couponId: string) => [...couponKeys.all, 'detail', couponId] as const,
  redemptions: (couponId: string, page: PageRequest) =>
    [...couponKeys.all, 'redemptions', couponId, ...pageKey(page)] as const,
};

export function refreshCoupons(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: couponKeys.all });
  void queryClient.invalidateQueries({ queryKey: auditKeys.all });
  void queryClient.invalidateQueries({ queryKey: filterNameKeys.kind('coupon') });
}

export const adminCouponQueries = {
  list: (query: ListSearch) =>
    queryOptions({
      queryKey: couponKeys.list(query),
      queryFn: ({ signal }) =>
        apiRequest(listPath('/admin/coupons', query), {
          signal,
          parse: (data) => adminCouponListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

  redemptions: (couponId: string, page: PageRequest) =>
    queryOptions({
      queryKey: couponKeys.redemptions(couponId, page),
      queryFn: ({ signal }) =>
        apiRequest(listPath(`/admin/coupons/${couponId}/redemptions`, pageSearch(page)), {
          signal,
          parse: (data) => adminCouponRedemptionListResponseSchema.parse(data),
        }),
      placeholderData: keepPreviousData,
    }),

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
