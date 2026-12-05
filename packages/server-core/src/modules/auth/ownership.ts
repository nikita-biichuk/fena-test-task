import { NotFoundError } from '../../infrastructure/errors';
import type { Principal } from './session/session.service';

/** Throws not found for another customer's record, never forbidden, so no order is revealed. */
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
