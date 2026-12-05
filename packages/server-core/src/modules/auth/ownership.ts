import { NotFoundError } from '../../infrastructure/errors';
import type { Principal } from './session/session.service';

/**
 * A record of another customer is reported as not found, never as forbidden, so one customer cannot
 * learn that another's order exists.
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
