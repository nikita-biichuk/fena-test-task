import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCouponSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { refreshCoupons } from './admin-coupons-queries';

/** Expires a coupon now. */
export function useExpireCoupon(couponId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/coupons/${couponId}/expire`, {
        method: 'POST',
        body: {},
        parse: (data) => adminCouponSchema.parse(data),
      }),
    onSettled: () => refreshCoupons(queryClient),
  });
}
