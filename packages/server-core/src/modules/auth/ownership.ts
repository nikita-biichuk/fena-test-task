import { NotFoundError } from '../../infrastructure/errors';
import type { Principal } from './session/session.service';

/**
 * Every customer read goes through this check. A record that belongs to another customer is
 * reported as not found, never as forbidden, so one customer cannot learn that another's order
 * exists. Pass the customer ID stored on the record (or `undefined` when it was not found).
 */
export function assertOwnedBy<T extends { customerId: string }>(
  record: T | null | undefined,
  principal: Principal,
  notFoundMessage = 'Not found.',
): T {
  if (!record || principal.kind !== 'customer' || record.customerId !== principal.id) {
    throw new NotFoundError(notFoundMessage);
  }
  return record;
}
