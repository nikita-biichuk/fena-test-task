import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCouponSchema, type CreateCouponRequest } from '@fena-test-task/shared';
import { apiRequest } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { refreshCoupons } from './admin-coupons-queries';

export function useCreateCoupon() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (coupon: CreateCouponRequest) =>
      apiRequest('/admin/coupons', {
        method: 'POST',
        body: coupon,
        parse: (data) => adminCouponSchema.parse(data),
      }),
    onSuccess: () => {
      toast.success('Coupon created');
      return refreshCoupons(queryClient);
    },
  });
}
