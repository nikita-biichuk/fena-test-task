import type { AuditActor } from '../audit';
import { ForbiddenError } from '../../infrastructure/errors';

/** The admin's ID, or 403 when the actor is not an admin. */
export function adminIdOf(actor: AuditActor): string {
  if (actor.type !== 'admin' || !actor.id) throw new ForbiddenError('Admins only.');
  return actor.id;
}
