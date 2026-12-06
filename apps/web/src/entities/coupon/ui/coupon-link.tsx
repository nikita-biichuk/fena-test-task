import { adminCouponPath } from '@/shared/config';
import { TextLink } from '@/shared/ui/text-link';

interface CouponLinkProps {
  couponId: string;
  code: string;
}

/** Opens the coupon's detail page; the code also names the link for assistive tech. */
export function CouponLink({ couponId, code }: CouponLinkProps) {
  return (
    <TextLink to={adminCouponPath(couponId)} label={`Open coupon ${code}`} className="font-mono">
      {code}
    </TextLink>
  );
}
