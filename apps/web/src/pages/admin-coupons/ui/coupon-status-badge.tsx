import { CheckCircle2Icon, TimerOffIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';

/** Whether a coupon can still be used, in words and an icon. */
export function CouponStatusBadge({ expired }: { expired: boolean }) {
  return expired ? (
    <Badge variant="destructive">
      <TimerOffIcon aria-hidden="true" />
      Expired
    </Badge>
  ) : (
    <Badge>
      <CheckCircle2Icon aria-hidden="true" />
      Active
    </Badge>
  );
}
