import { isUuid } from '@fena-test-task/shared';
import { NotFoundError } from './domain-errors';

/** Throws `notFound` (a message or an error factory) when `id` is not a UUID, without a query. */
export function requireUuid(id: string, notFound: string | (() => Error)): void {
  if (isUuid(id)) return;
  throw typeof notFound === 'string' ? new NotFoundError(notFound) : notFound();
}
