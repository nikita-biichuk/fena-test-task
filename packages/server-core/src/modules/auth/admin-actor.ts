import type { AuditActor } from '../audit';
import type { Principal } from './session/session.service';

export function adminActor(principal: Principal): AuditActor {
  return { type: 'admin', id: principal.id };
}
