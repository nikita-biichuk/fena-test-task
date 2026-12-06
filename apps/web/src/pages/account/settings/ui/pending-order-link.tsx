import { orderReference } from '@fena-test-task/shared';
import { orderPath } from '@/shared/config';
import { RefusalLink } from './refusal-link';

/** The way to the order that blocks a change, named by its number. */
export function PendingOrderLink({ orderId }: { orderId: string }) {
  return <RefusalLink to={orderPath(orderId)}>Open order {orderReference(orderId)}</RefusalLink>;
}
