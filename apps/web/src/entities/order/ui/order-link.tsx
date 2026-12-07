import { adminOrderPath } from '@/shared/config';
import { TextLink } from '@/shared/ui/text-link';
import { orderReference } from '@fena-test-task/shared';

interface OrderLinkProps {
  orderId: string;
  className?: string;
}

/** Named "Open order ..." for assistive tech. */
export function OrderLink({ orderId, className }: OrderLinkProps) {
  return (
    <TextLink
      to={adminOrderPath(orderId)}
      label={`Open order ${orderReference(orderId)}`}
      className={className}
    >
      {orderReference(orderId)}
    </TextLink>
  );
}
