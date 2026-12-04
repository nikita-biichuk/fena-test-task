import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminCouponDetailSchema,
  adminCouponListResponseSchema,
  adminCouponSchema,
  type CreateCouponRequest,
} from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { listSearchString } from '@/shared/lib/use-list-params';

const couponsKey = ['admin', 'coupons'] as const;

/** Reads of the admin coupons pages. */
export const adminCouponQueries = {
  /** One page of coupons with their counts. */
  list: (query: Record<string, string | number | undefined>) =>
    queryOptions({
      queryKey: [...couponsKey, 'list', query] as const,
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
      queryKey: [...couponsKey, 'detail', couponId] as const,
      queryFn: ({ signal }) =>
        apiRequest(`/admin/coupons/${couponId}`, {
          signal,
          parse: (data) => adminCouponDetailSchema.parse(data),
        }),
    }),
};

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: couponsKey });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
  };
}

/** Creates a coupon. */
export function useCreateCoupon() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (coupon: CreateCouponRequest) =>
      apiRequest('/admin/coupons', {
        method: 'POST',
        body: coupon,
        parse: (data) => adminCouponSchema.parse(data),
      }),
    onSuccess: refresh,
  });
}

/** Expires a coupon now. */
export function useExpireCoupon(couponId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/coupons/${couponId}/expire`, {
        method: 'POST',
        body: {},
        parse: (data) => adminCouponSchema.parse(data),
      }),
    onSettled: refresh,
  });
}

/** Lets the customers with these emails use the coupon. */
export function useAssignCoupon(couponId: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (emails: string[]) =>
      apiRequest(`/admin/coupons/${couponId}/assign`, {
        method: 'POST',
        body: { emails },
        parse: (data) => adminCouponDetailSchema.parse(data),
      }),
    onSuccess: refresh,
  });
}
