import type {
  AuditAction,
  AuditActorType,
  AuditCategory,
  AuditOutcome,
  AuditTargetType,
} from '../model/types';

/** Typed over every action, so a new action must be named here. */
const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'auth.login_link_requested': 'Login link requested',
  'auth.login_succeeded': 'Logged in',
  'auth.login_failed': 'Login refused',
  'auth.logout': 'Logged out',
  'order.created': 'Order placed',
  'order.paid': 'Order paid',
  'order.expired': 'Order expired',
  'order.refunded': 'Order refunded',
  'order.confirmation_resent': 'Confirmation email sent again',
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
  'customer.suspended': 'Customer suspended',
  'customer.unsuspended': 'Customer suspension lifted',
  'customer.deleted': 'Customer deleted',
  'product.created': 'Product created',
  'product.updated': 'Product edited',
  'coupon.created': 'Coupon created',
  'coupon.expired': 'Coupon expired',
  'coupon.assigned': 'Coupon assigned',
  'ticket.closed': 'Ticket closed',
  'ticket.reopened': 'Ticket reopened',
  'ticket.anonymised': 'Ticket anonymised',
  'system.setting_updated': 'Setting changed',
  'notification.email_sent': 'Email sent',
  'notification.email_failed': 'Email failed',
  'notification.email_retried': 'Email retried',
  'notification.template_updated': 'Template saved',
  'notification.template_reset': 'Template reset to default',
};

/** The words for an action the labels do not know, such as one from a newer server. */
export function auditActionLabel(action: string): string {
  return (AUDIT_ACTION_LABELS as Record<string, string>)[action] ?? action.replace(/[._]/g, ' ');
}

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  auth: 'Login',
  order: 'Orders',
  payment: 'Payments',
  refund: 'Refunds',
  coupon: 'Coupons',
  notification: 'Email',
  customer: 'Customers',
  product: 'Products',
  ticket: 'Tickets',
  system: 'System',
};

export const AUDIT_ACTOR_LABELS: Record<AuditActorType, string> = {
  customer: 'Customer',
  admin: 'Admin',
  system: 'System',
  anonymous: 'Visitor',
};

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
  ticket: 'Ticket',
};

export const AUDIT_OUTCOME_LABELS: Record<AuditOutcome, string> = {
  success: 'Success',
  failure: 'Failure',
};
