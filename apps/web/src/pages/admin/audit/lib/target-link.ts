import type { AdminAuditEntry } from '@fena-test-task/shared';
import { adminCouponPath, adminLinks, adminOrderPath, adminTicketPath } from '@/shared/config';

type Target = NonNullable<AdminAuditEntry['target']>;

/** The page an audit target opens, or `null` for a kind that has none (an email, a setting). */
export function auditTargetPath(target: Target): string | null {
  switch (target.type) {
    case 'order':
      return adminOrderPath(target.id);
    case 'coupon':
      return adminCouponPath(target.id);
    case 'customer':
      return adminLinks.customer(target.id);
    case 'product':
      return adminLinks.product(target.id);
    case 'ticket':
      return adminTicketPath(target.id);
    // A refund has no page of its own, and the queue cannot be narrowed to one refund by its ID.
    case 'refund':
      return adminLinks.refunds({ status: 'all' });
    default:
      return null;
  }
}

/** The audit log filtered to everything one admin or customer did; the type lets the chip know whose ID it is. */
export function auditActorPath(actor: AdminAuditEntry['actor']): string | null {
  const personal = actor.type === 'admin' || actor.type === 'customer';
  return personal && actor.id
    ? adminLinks.audit({ actorType: actor.type, actorId: actor.id })
    : null;
}
