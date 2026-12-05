import { isUuid } from '@fena-test-task/shared';
import { NotFoundError } from './domain-errors';

/**
 * The database is never asked about an ID that is not a UUID. `notFound` is the 404 message, or a
 * function that makes a more specific error.
 */
export function requireUuid(id: string, notFound: string | (() => Error)): void {
  if (isUuid(id)) return;
  throw typeof notFound === 'string' ? new NotFoundError(notFound) : notFound();
}
