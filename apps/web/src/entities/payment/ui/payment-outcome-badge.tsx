import { CheckCircle2Icon, XCircleIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { PaymentAttempt } from '../model/types';

interface PaymentOutcomeBadgeProps {
  outcome: PaymentAttempt['outcome'];
}

/** How a payment attempt ended, in words and an icon (never colour alone). */
export function PaymentOutcomeBadge({ outcome }: PaymentOutcomeBadgeProps) {
  if (outcome === 'succeeded') {
    return (
      <Badge>
        <CheckCircle2Icon aria-hidden="true" />
        Succeeded
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <XCircleIcon aria-hidden="true" />
      Failed
    </Badge>
  );
}
