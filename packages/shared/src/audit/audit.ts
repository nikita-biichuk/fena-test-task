import { z } from 'zod';

/** Audit categories, as stored in `audit_logs.category`. */
export const AUDIT_CATEGORIES = [
  'auth',
  'order',
  'payment',
  'refund',
  'coupon',
  'notification',
  'customer',
  'product',
  'ticket',
  'system',
] as const;

/** One audit category. */
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

/** Whether the audited step worked. */
export const AUDIT_OUTCOMES = ['success', 'failure'] as const;

/** One audit outcome. */
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/** Who caused an audited step. */
export const AUDIT_ACTOR_TYPES = ['customer', 'admin', 'system', 'anonymous'] as const;

/** One audit actor type. */
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

/** What an audit row is about. If an event relates to an order, the target is the order. */
export const AUDIT_TARGET_TYPES = [
  'order',
  'customer',
  'admin',
  'product',
  'coupon',
  'refund',
  'payment',
  'email',
  'email_template',
  'setting',
  'ticket',
] as const;

/** One audit target type. */
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** Every audited action and its category, so the category can never disagree with the action. */
export const AUDIT_ACTION_CATEGORY = {
  'auth.login_link_requested': 'auth',
  'auth.login_succeeded': 'auth',
  'auth.login_failed': 'auth',
  'auth.logout': 'auth',
  'order.created': 'order',
  'order.paid': 'order',
  'order.expired': 'order',
  'order.refunded': 'order',
  'order.confirmation_resent': 'order',
  'payment.attempt_succeeded': 'payment',
  'payment.attempt_failed': 'payment',
  'refund.requested': 'refund',
  'refund.approved': 'refund',
  'refund.rejected': 'refund',
  'refund.processing': 'refund',
  'refund.completed': 'refund',
  'refund.failed': 'refund',
  'customer.lookup_failed': 'customer',
  'system.setting_updated': 'system',
  'notification.email_sent': 'notification',
  'notification.email_failed': 'notification',
  'notification.email_retried': 'notification',
  'notification.template_updated': 'notification',
  'notification.template_reset': 'notification',
  'customer.updated': 'customer',
  'customer.suspended': 'customer',
  'customer.unsuspended': 'customer',
  'customer.deleted': 'customer',
  'product.created': 'product',
  'product.updated': 'product',
  'coupon.created': 'coupon',
  'coupon.expired': 'coupon',
  'coupon.assigned': 'coupon',
  'ticket.closed': 'ticket',
  'ticket.reopened': 'ticket',
  'ticket.anonymised': 'ticket',
} as const satisfies Record<string, AuditCategory>;

/** A typed audit action such as `notification.email_sent`. */
export type AuditAction = keyof typeof AUDIT_ACTION_CATEGORY;

/** Every audit action, for validation and filters. */
export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_CATEGORY) as AuditAction[];

/** Metadata of an audit row: a free JSON object with a few documented keys. Never holds secrets. */
export const auditMetadataSchema = z.looseObject({
  changes: z.record(z.string(), z.object({ from: z.json(), to: z.json() })).optional(),
  actorLabel: z.string().optional(),
  ip: z.string().optional(),
  userAgent: z.string().optional(),
  attempt: z.number().int().optional(),
  amountMinor: z.number().int().optional(),
  error: z.string().max(500).optional(),
  /** Why a payment attempt failed (a code from `PAYMENT_FAILURE_REASONS`). */
  reason: z.string().optional(),
  /** What triggered a system step, such as `job` or `sweeper` for an expiry. */
  trigger: z.string().optional(),
  /** The type of the email an email audit row is about. */
  emailType: z.string().optional(),
  currency: z.string().optional(),
  /** The refund an audit row of a refund step is about (the row's target is the order). */
  refundId: z.string().optional(),
  /** The outcome an admin picked for a simulated refund: `success` or `failure`. */
  simulate: z.string().optional(),
});

/** Type of audit metadata. */
export type AuditMetadata = z.infer<typeof auditMetadataSchema>;
