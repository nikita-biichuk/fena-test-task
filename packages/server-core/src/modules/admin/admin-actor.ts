import type { AuditActor } from '../audit';
import type { Principal } from '../auth';

/** The audit actor for a request an admin made. */
export function adminActor(principal: Principal): AuditActor {
  return { type: 'admin', id: principal.id };
}
