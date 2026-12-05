import { CheckCircle2Icon, ClockIcon, Undo2Icon, XCircleIcon } from 'lucide-react';
import { Badge } from '@/shared/ui/badge';
import { ORDER_STATUS_LABELS } from '../config/labels';
import type { OrderPaymentStatus } from '../model/types';

interface OrderStatusBadgeProps {
  status: OrderPaymentStatus;
}

export function OrderStatusBadge({ status }: OrderStatusBadgeProps) {
  const label = ORDER_STATUS_LABELS[status];
  if (status === 'paid') {
    return (
      <Badge variant="success">
        <CheckCircle2Icon aria-hidden="true" />
        {label}
      </Badge>
    );
  }
  if (status === 'refunded') {
    return (
      <Badge variant="outline">
        <Undo2Icon aria-hidden="true" />
        {label}
      </Badge>
    );
  }
  if (status === 'expired') {
    return (
      <Badge variant="destructive">
        <XCircleIcon aria-hidden="true" />
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="warning">
      <ClockIcon aria-hidden="true" />
      {label}
    </Badge>
  );
}
