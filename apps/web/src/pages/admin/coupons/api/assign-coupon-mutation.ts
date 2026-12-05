import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminCouponDetailSchema } from '@fena-test-task/shared';
import { apiRequest, isApiError } from '@/shared/api';
import { toast } from '@/shared/ui/sonner';
import { couponErrorMessage } from '../model/messages';
import { refreshCoupons } from './admin-coupons-queries';

export function useAssignCoupon(couponId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (emails: string[]) =>
      apiRequest(`/admin/coupons/${couponId}/assign`, {
        method: 'POST',
        body: { emails },
        parse: (data) => adminCouponDetailSchema.parse(data),
      }),
    onSuccess: () => {
      toast.success('Coupon assigned', {
        description:
          'These customers can use the coupon now. Customers who already had it were skipped.',
      });
      return refreshCoupons(queryClient);
    },
    // A refused list of emails is shown under the field; any other failure is a toast.
    onError: (error) => {
      if (!isApiError(error, 'VALIDATION_FAILED')) toast.error(couponErrorMessage(error));
    },
  });
}
