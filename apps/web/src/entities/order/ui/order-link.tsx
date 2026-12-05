import { Link } from 'react-router';
import { adminOrderPath } from '@/shared/config';
import { orderReference } from '@fena-test-task/shared';

const DEFAULT_CLASS_NAME = 'font-medium underline-offset-4 hover:underline focus-visible:underline';

interface OrderLinkProps {
  orderId: string;
  /** Replaces the default look (medium weight, underline on hover and focus). */
  className?: string;
}

/** The short order number as a link to the admin order page, named "Open order ..." for assistive tech. */
export function OrderLink({ orderId, className = DEFAULT_CLASS_NAME }: OrderLinkProps) {
  return (
    <Link
      to={adminOrderPath(orderId)}
      className={className}
      aria-label={`Open order ${orderReference(orderId)}`}
    >
      {orderReference(orderId)}
    </Link>
  );
}
