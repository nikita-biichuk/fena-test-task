import {
  BanIcon,
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  ThumbsUpIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { ADMIN_REFUND_LABELS, CUSTOMER_REFUND_LABELS } from '../config/labels';
import type { CustomerRefundStatus, RefundStatus } from '../model/types';

type Variant = 'default' | 'secondary' | 'destructive' | 'outline';

const CUSTOMER_LOOK: Record<CustomerRefundStatus, { icon: LucideIcon; variant: Variant }> = {
  requested: { icon: ClockIcon, variant: 'secondary' },
  approved: { icon: ThumbsUpIcon, variant: 'secondary' },
  rejected: { icon: BanIcon, variant: 'destructive' },
  processing: { icon: Loader2Icon, variant: 'secondary' },
  refunded: { icon: CheckCircle2Icon, variant: 'default' },
};

const ADMIN_LOOK: Record<RefundStatus, { icon: LucideIcon; variant: Variant }> = {
  ...CUSTOMER_LOOK,
  refund_failed: { icon: TriangleAlertIcon, variant: 'destructive' },
};

/** A refund status as the customer sees it, in words and an icon (never colour alone). */
export function RefundStatusBadge({ status }: { status: CustomerRefundStatus }) {
  const { icon: Icon, variant } = CUSTOMER_LOOK[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {CUSTOMER_REFUND_LABELS[status]}
    </Badge>
  );
}

/** A refund status as an admin sees it, including a failed attempt. */
export function AdminRefundStatusBadge({ status }: { status: RefundStatus }) {
  const { icon: Icon, variant } = ADMIN_LOOK[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      {ADMIN_REFUND_LABELS[status]}
    </Badge>
  );
}
