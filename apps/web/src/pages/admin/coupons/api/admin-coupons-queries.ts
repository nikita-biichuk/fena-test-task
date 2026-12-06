import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';
import {
  adminCouponDetailSchema,
  adminCouponListResponseSchema,
  adminCouponRedemptionListResponseSchema,
} from '@fena-test-task/shared';
import { auditKeys } from '@/entities/audit';
import { apiRequest } from '@/shared/api';
import {
  listPath,
  listSearchString,
  pageSearch,
  type ListSearch,
  type PageRequest,
} from '@/shared/lib/use-list-params';

const couponKeys = {
  all: ['admin', 'coupons'] as const,
  list: (query: ListSearch) => [...couponKeys.all, 'list', query] as const,
  detail: (couponId: string) => [...couponKeys.all, 'detail', couponId] as const,
  redemptions: (couponId: string, { cursor, limit }: PageRequest) =>
    [...couponKeys.all, 'redemptions', couponId, cursor ?? 'first', limit ?? 'default'] as const,
};

export function refreshCoupons(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: couponKeys.all });
  void queryClient.invalidateQueries({ queryKey: auditKeys.all });
}

export const adminCouponQueries = {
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
