import { Link } from 'react-router';
import { orderReference } from '@fena-test-task/shared';
import { orderPath } from '@/shared/config';

/** The way to the order that blocks a change, named by its number. */
export function PendingOrderLink({ orderId }: { orderId: string }) {
  return (
    <>
      {' '}
      <Link to={orderPath(orderId)} className="font-medium underline underline-offset-4">
        Open order {orderReference(orderId)}
      </Link>
    </>
  );
}
