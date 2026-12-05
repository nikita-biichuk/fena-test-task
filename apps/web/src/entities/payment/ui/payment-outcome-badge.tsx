import { CheckCircle2Icon, XCircleIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import type { PaymentAttempt } from '../model/types';

interface PaymentOutcomeBadgeProps {
  outcome: PaymentAttempt['outcome'];
}

/** In words and an icon, never colour alone. */
export function PaymentOutcomeBadge({ outcome }: PaymentOutcomeBadgeProps) {
  if (outcome === 'succeeded') {
    return (
      <Badge variant="success">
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
