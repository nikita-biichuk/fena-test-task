import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCouponDetailSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { refreshCoupons } from './admin-coupons-queries';

/** Lets the customers with these emails use the coupon. */
export function useAssignCoupon(couponId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (emails: string[]) =>
      apiRequest(`/admin/coupons/${couponId}/assign`, {
        method: 'POST',
        body: { emails },
        parse: (data) => adminCouponDetailSchema.parse(data),
      }),
    onSuccess: () => refreshCoupons(queryClient),
  });
}
