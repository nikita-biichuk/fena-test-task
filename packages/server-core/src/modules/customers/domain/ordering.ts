import type { CustomerStatus } from '@fena-test-task/shared';

/** Why an account may not order: it is suspended, or it was deleted. */
export type OrderingRefusal = 'suspended' | 'deleted';

/** The one rule on who may quote, order and pay; each caller maps the answer to its own error. */
export function orderingRefusal(status: CustomerStatus): OrderingRefusal | null {
  if (status === 'suspended') return 'suspended';
  if (status === 'deleted') return 'deleted';
  return null;
}
