import { isUuid } from '@fena-test-task/shared';
import { NotFoundError } from './domain-errors';

/**
 * Throws a 404 when an ID from a URL is not a UUID, so the database is never asked about it.
 * `notFound` is the 404 message, or a function that makes a more specific error.
 */
export function requireUuid(id: string, notFound: string | (() => Error)): void {
  if (isUuid(id)) return;
  throw typeof notFound === 'string' ? new NotFoundError(notFound) : notFound();
}
