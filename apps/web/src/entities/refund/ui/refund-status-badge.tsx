import {
  BanIcon,
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  ThumbsUpIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { Badge } from '@/shared/ui/badge';
import { ADMIN_REFUND_LABELS, CUSTOMER_REFUND_LABELS } from '../config/labels';
import type { CustomerRefundStatus, RefundStatus } from '../model/types';

type Variant = NonNullable<ComponentProps<typeof Badge>['variant']>;

const CUSTOMER_LOOK: Record<CustomerRefundStatus, { icon: LucideIcon; variant: Variant }> = {
  requested: { icon: ClockIcon, variant: 'warning' },
  approved: { icon: ThumbsUpIcon, variant: 'secondary' },
  rejected: { icon: BanIcon, variant: 'destructive' },
  processing: { icon: Loader2Icon, variant: 'secondary' },
  refunded: { icon: CheckCircle2Icon, variant: 'success' },
};

const ADMIN_LOOK: Record<RefundStatus, { icon: LucideIcon; variant: Variant }> = {
  ...CUSTOMER_LOOK,
  refund_failed: { icon: TriangleAlertIcon, variant: 'destructive' },
};

/** In words and an icon, never colour alone. */
export function RefundStatusBadge({ status }: { status: CustomerRefundStatus }) {
  const { icon: Icon, variant } = CUSTOMER_LOOK[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {CUSTOMER_REFUND_LABELS[status]}
    </Badge>
  );
}

/** Includes a failed attempt. */
export function AdminRefundStatusBadge({ status }: { status: RefundStatus }) {
  const { icon: Icon, variant } = ADMIN_LOOK[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {ADMIN_REFUND_LABELS[status]}
    </Badge>
  );
}
