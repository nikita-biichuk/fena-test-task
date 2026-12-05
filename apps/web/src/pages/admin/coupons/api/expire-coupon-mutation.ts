import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCouponSchema } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { refreshCoupons } from './admin-coupons-queries';

export function useExpireCoupon(couponId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/admin/coupons/${couponId}/expire`, {
        method: 'POST',
        body: {},
        parse: (data) => adminCouponSchema.parse(data),
      }),
    onSuccess: () => toast.success('Coupon expired'),
    onSettled: () => refreshCoupons(queryClient),
  });
}
