import type {
  AuditAction,
  AuditActorType,
  AuditCategory,
  AuditOutcome,
  AuditTargetType,
} from '../model/types';

/** What each audited action is called on screen. Typed over every action, so a new action must be named here. */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'auth.login_link_requested': 'Login link requested',
  'auth.login_succeeded': 'Logged in',
  'auth.login_failed': 'Login refused',
  'auth.logout': 'Logged out',
  'order.created': 'Order placed',
  'order.paid': 'Order paid',
  'order.expired': 'Order expired',
  'order.refunded': 'Order refunded',
  'payment.attempt_succeeded': 'Payment attempt succeeded',
  'payment.attempt_failed': 'Payment attempt failed',
  'refund.requested': 'Refund requested',
  'refund.approved': 'Refund approved',
  'refund.rejected': 'Refund rejected',
  'refund.processing': 'Refund simulated',
  'refund.completed': 'Refund completed',
  'refund.failed': 'Refund attempt failed',
  'customer.lookup_failed': 'Checkout email lookup failed',
  'customer.updated': 'Customer edited',
  'product.updated': 'Product edited',
  'coupon.created': 'Coupon created',
  'coupon.expired': 'Coupon expired',
  'coupon.assigned': 'Coupon assigned',
  'system.setting_updated': 'Setting changed',
  'notification.email_sent': 'Email sent',
  'notification.email_failed': 'Email failed',
  'notification.email_retried': 'Email retried',
  'notification.template_updated': 'Template saved',
  'notification.template_reset': 'Template reset to default',
};

/** The words for an action the labels do not know, such as one from a newer server: `order.created` becomes `order created`. */
export function auditActionLabel(action: string): string {
  return (AUDIT_ACTION_LABELS as Record<string, string>)[action] ?? action.replace(/[._]/g, ' ');
}

/** What each audit category is called. */
export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  auth: 'Login',
  order: 'Orders',
  payment: 'Payments',
  refund: 'Refunds',
  coupon: 'Coupons',
  notification: 'Email',
  customer: 'Customers',
  product: 'Products',
  system: 'System',
};

/** What each kind of actor is called. */
export const AUDIT_ACTOR_LABELS: Record<AuditActorType, string> = {
  customer: 'Customer',
  admin: 'Admin',
  system: 'System',
  anonymous: 'Visitor',
};

/** What each kind of target is called. */
export const AUDIT_TARGET_LABELS: Record<AuditTargetType, string> = {
  order: 'Order',
  customer: 'Customer',
  admin: 'Admin',
  product: 'Product',
  coupon: 'Coupon',
  refund: 'Refund',
  payment: 'Payment',
  email: 'Email',
  email_template: 'Email template',
  setting: 'Setting',
};

/** What each outcome is called. */
export const AUDIT_OUTCOME_LABELS: Record<AuditOutcome, string> = {
  success: 'Success',
  failure: 'Failure',
};
