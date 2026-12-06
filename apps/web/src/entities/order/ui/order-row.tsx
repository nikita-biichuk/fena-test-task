import type { ReactNode } from 'react';
import { formatMoney, orderReference } from '@fena-test-task/shared';
import { orderPath } from '@/shared/config';
import { formatDateTime } from '@/shared/lib/time';
import { ListRowLink } from '@/shared/ui/list-row-link';
import type { OrderSummary } from '../model/types';
import { OrderStatusBadge } from './order-status-badge';

interface OrderRowProps {
  order: OrderSummary;
  /** Badges after the payment status, such as a refund on its way. */
  extraBadges?: ReactNode;
}

/** A customer's order as one row that opens it: number, status, date, items and total. */
export function OrderRow({ order, extraBadges }: OrderRowProps) {
  return (
    <ListRowLink to={orderPath(order.id)} trailing={formatMoney(order.totalMinor, order.currency)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">Order {orderReference(order.id)}</span>
        <OrderStatusBadge status={order.status} />
        {extraBadges}
      </div>
      <span className="text-sm text-muted-foreground">
        {formatDateTime(order.createdAt)} · {order.itemCount}{' '}
        {order.itemCount === 1 ? 'item' : 'items'}
      </span>
    </ListRowLink>
  );
}
