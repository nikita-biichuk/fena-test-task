import { z } from 'zod';
import {
  AUDIT_ACTOR_TYPES,
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  AUDIT_TARGET_TYPES,
  auditMetadataSchema,
} from '../audit/audit';
import { idFilter } from '../common/ids';
import { timeZoneSchema } from '../common/time-zone';
import { CURRENCIES } from '../common/market';
import { EMAIL_TYPES } from '../email/email';
import { orderSchema, ORDER_PAYMENT_STATUSES } from '../orders/order';
import { PAYMENT_FAILURE_REASONS, PAYMENT_OUTCOMES } from '../payments/payment';
import { listPageSchema, pagingQueryShape } from '../common/paging';
import { adminRefundSchema } from '../refunds/refund';

/** Who an admin screen shows for a customer: the ID, the name and the email. */
export const adminPersonSchema = z.object({ id: z.string(), name: z.string(), email: z.string() });

/** Type of the person an admin screen shows for a customer. */
export type AdminPerson = z.infer<typeof adminPersonSchema>;

/** A calendar day such as `2026-12-04`, read as a whole day in the request's `tz`. */
const day = z.iso.date();

/** A search box value: trimmed, and an empty one means no search. */
export const searchText = z
  .string()
  .trim()
  .max(100)
  .transform((value) => (value === '' ? undefined : value))
  .optional();

/** The windows the dashboard can look at: the last 7 days, the last 30 days, or all time. */
export const DASHBOARD_RANGES = ['7d', '30d', 'all'] as const;

/** One dashboard window. */
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

/** Query of the dashboard. */
export const dashboardQuerySchema = z.object({ range: z.enum(DASHBOARD_RANGES).default('7d') });

/** Type of the dashboard query, after defaults. */
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

const count = z.number().int().min(0);
const rate = z.number().min(0).nullable();

/** Dashboard numbers for one window; a rate with nothing to divide is `null`. */
export const dashboardResponseSchema = z.object({
  range: z.enum(DASHBOARD_RANGES),
  ordersByStatus: z.object({
    pending: count,
    paid: count,
    expired: count,
    refunded: count,
  }),
  conversion: z.object({ paid: count, expired: count, rate }),
  refundRate: z.object({ refunded: count, paid: count, rate }),
  failedEmails: count,
  revenue: z.array(
    z.object({
      currency: z.enum(CURRENCIES),
      paidMinor: z.number().int(),
      refundedMinor: z.number().int(),
      netMinor: z.number().int(),
    }),
  ),
});

/** Type of the dashboard answer. */
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

/** The columns the admin orders list can sort by. */
export const ADMIN_ORDER_SORTS = ['createdAt', 'totalMinor', 'status', 'currency'] as const;

/** One sort column of the orders list. */
export type AdminOrderSort = (typeof ADMIN_ORDER_SORTS)[number];

/** The filter values of the admin orders list: one status, or `completed` for paid and refunded together. */
export const ADMIN_ORDER_STATUS_FILTERS = [...ORDER_PAYMENT_STATUSES, 'completed'] as const;

/** One status filter value of the orders list. */
export type AdminOrderStatusFilter = (typeof ADMIN_ORDER_STATUS_FILTERS)[number];

/** Query of the admin orders list: filters (and customer, coupon or product ID), order ID or email search, sort and cursor. */
export const adminOrderListQuerySchema = z.object({
  status: z.enum(ADMIN_ORDER_STATUS_FILTERS).optional(),
  currency: z.enum(CURRENCIES).optional(),
  from: day.optional(),
  to: day.optional(),
  tz: timeZoneSchema,
  search: searchText,
  customerId: idFilter,
  couponId: idFilter,
  productId: idFilter,
  sort: z.enum(ADMIN_ORDER_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the admin orders query, after defaults. */
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;

/** One row of the admin orders list. */
export const adminOrderListItemSchema = z.object({
  id: z.string(),
  customerId: z.string(),
  /** The email stored on the order when it was placed. */
  customerEmail: z.string(),
  status: z.enum(ORDER_PAYMENT_STATUSES),
  currency: z.enum(CURRENCIES),
  totalMinor: z.number().int().min(0),
  itemCount: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
});

/** Type of one row of the admin orders list. */
export type AdminOrderListItem = z.infer<typeof adminOrderListItemSchema>;

/** Answer of the admin orders list. */
export const adminOrderListResponseSchema = listPageSchema(adminOrderListItemSchema);

/** Type of the admin orders list answer. */
export type AdminOrderListResponse = z.infer<typeof adminOrderListResponseSchema>;

/** One payment attempt as an admin sees it, with the provider details. */
export const adminPaymentAttemptSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  customer: adminPersonSchema.nullable(),
  amountMinor: z.number().int().min(0),
  currency: z.enum(CURRENCIES),
  outcome: z.enum(PAYMENT_OUTCOMES),
  reason: z.enum(PAYMENT_FAILURE_REASONS).nullable(),
  provider: z.string(),
  providerReference: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

/** Type of one payment attempt for admins. */
export type AdminPaymentAttempt = z.infer<typeof adminPaymentAttemptSchema>;

/** One audit row as an admin sees it. The actor carries a readable label when one is known. */
export const adminAuditEntrySchema = z.object({
  id: z.number().int(),
  occurredAt: z.iso.datetime(),
  category: z.enum(AUDIT_CATEGORIES),
  action: z.string(),
  outcome: z.enum(AUDIT_OUTCOMES),
  actor: z.object({
    type: z.enum(AUDIT_ACTOR_TYPES),
    id: z.string().nullable(),
    label: z.string().nullable(),
  }),
  target: z.object({ type: z.enum(AUDIT_TARGET_TYPES), id: z.string() }).nullable(),
  requestId: z.string().nullable(),
  metadata: auditMetadataSchema,
});

/** Type of one audit row for admins. */
export type AdminAuditEntry = z.infer<typeof adminAuditEntrySchema>;

/** Everything about one order for an admin: lines, totals, attempts, refund and timeline. */
export const adminOrderDetailSchema = z.object({
  order: orderSchema,
  customer: adminPersonSchema.nullable(),
  /** The coupon the order used (its code is on the order), so the page can open the coupon. */
  couponId: z.string().nullable(),
  paidAt: z.iso.datetime().nullable(),
  payments: z.array(adminPaymentAttemptSchema),
  refund: adminRefundSchema.nullable(),
  /** Every audit row about the order, oldest first. */
  timeline: z.array(adminAuditEntrySchema),
});

/** Type of the admin order detail. */
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>;

/** What an admin can do to one order from its page. */
export const ADMIN_ORDER_ACTIONS = ['expire', 'resend_confirmation', 'open_refund'] as const;

/** One admin order action. */
export type AdminOrderAction = (typeof ADMIN_ORDER_ACTIONS)[number];

/** The answer of an admin order action: which action ran on which order (the page reads the order again). */
export const adminOrderActionResponseSchema = z.object({
  action: z.enum(ADMIN_ORDER_ACTIONS),
  orderId: z.string(),
});

/** Type of the answer of an admin order action. */
export type AdminOrderActionResponse = z.infer<typeof adminOrderActionResponseSchema>;

/** The columns the transactions list can sort by. */
export const ADMIN_TRANSACTION_SORTS = ['createdAt', 'amountMinor', 'outcome'] as const;

/** One sort column of the transactions list. */
export type AdminTransactionSort = (typeof ADMIN_TRANSACTION_SORTS)[number];

/** Query of the transactions page: outcome, currency, date, customer and order filters, sort, cursor. */
export const adminTransactionListQuerySchema = z.object({
  outcome: z.enum(PAYMENT_OUTCOMES).optional(),
  currency: z.enum(CURRENCIES).optional(),
  from: day.optional(),
  to: day.optional(),
  tz: timeZoneSchema,
  search: searchText,
  customerId: idFilter,
  orderId: idFilter,
  sort: z.enum(ADMIN_TRANSACTION_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the transactions query, after defaults. */
export type AdminTransactionListQuery = z.infer<typeof adminTransactionListQuerySchema>;

/** Answer of the transactions list. */
export const adminTransactionListResponseSchema = listPageSchema(adminPaymentAttemptSchema);

/** Type of the transactions list answer. */
export type AdminTransactionListResponse = z.infer<typeof adminTransactionListResponseSchema>;

/** The columns the failed emails list can sort by. */
export const ADMIN_EMAIL_SORTS = ['failedAt', 'createdAt', 'attempts'] as const;

/** One sort column of the failed emails list. */
export type AdminEmailSort = (typeof ADMIN_EMAIL_SORTS)[number];

/** Query of the failed emails page: an optional type filter, a sort and the cursor members. */
export const adminEmailListQuerySchema = z.object({
  type: z.enum(EMAIL_TYPES).optional(),
  sort: z.enum(ADMIN_EMAIL_SORTS).default('failedAt'),
  ...pagingQueryShape,
});

/** Type of the failed emails query, after defaults. */
export type AdminEmailListQuery = z.infer<typeof adminEmailListQuerySchema>;

/** One failed email: the outbox row without its rendered body. */
export const adminFailedEmailSchema = z.object({
  id: z.string(),
  type: z.enum(EMAIL_TYPES),
  to: z.string(),
  attempts: z.number().int().min(0),
  /** The last error, with email addresses already removed. */
  lastError: z.string().nullable(),
  /** The customer the recipient address belongs to, when it is one (a deleted account has none). */
  customerId: z.string().nullable(),
  target: z.object({ type: z.enum(AUDIT_TARGET_TYPES), id: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
  failedAt: z.iso.datetime().nullable(),
});

/** Type of one failed email. */
export type AdminFailedEmail = z.infer<typeof adminFailedEmailSchema>;

/** Answer of the failed emails list. */
export const adminEmailListResponseSchema = listPageSchema(adminFailedEmailSchema);

/** Type of the failed emails answer. */
export type AdminEmailListResponse = z.infer<typeof adminEmailListResponseSchema>;

/** Answer of a retry: the row after it went back to `pending`. */
export const adminEmailRetryResponseSchema = z.object({
  email: z.object({ id: z.string(), status: z.string() }),
});

/** Type of the retry answer. */
export type AdminEmailRetryResponse = z.infer<typeof adminEmailRetryResponseSchema>;

/** Body of "retry all": the type filter of the page it is clicked on, if any. */
export const adminEmailRetryAllBodySchema = z.object({ type: z.enum(EMAIL_TYPES).optional() });

/** Type of the retry all body. */
export type AdminEmailRetryAllBody = z.infer<typeof adminEmailRetryAllBodySchema>;

/** Answer of retry all: what went back to `pending` now and how many retryable failed emails are left. */
export const adminEmailRetryAllResponseSchema = z.object({
  retried: z.number().int().min(0),
  remaining: z.number().int().min(0),
});

/** Type of the retry all answer. */
export type AdminEmailRetryAllResponse = z.infer<typeof adminEmailRetryAllResponseSchema>;

/** Query of the audit log: category, actor, target and date filters, time sort and cursor. */
export const adminAuditListQuerySchema = z.object({
  category: z.enum(AUDIT_CATEGORIES).optional(),
  action: z.string().trim().min(1).max(80).optional(),
  outcome: z.enum(AUDIT_OUTCOMES).optional(),
  actorType: z.enum(AUDIT_ACTOR_TYPES).optional(),
  actorId: z.string().trim().min(1).max(80).optional(),
  targetType: z.enum(AUDIT_TARGET_TYPES).optional(),
  targetId: z.string().trim().min(1).max(80).optional(),
  from: day.optional(),
  to: day.optional(),
  tz: timeZoneSchema,
  ...pagingQueryShape,
});

/** Type of the audit log query, after defaults. */
export type AdminAuditListQuery = z.infer<typeof adminAuditListQuerySchema>;

/** Answer of the audit log list. */
export const adminAuditListResponseSchema = listPageSchema(adminAuditEntrySchema);

/** Type of the audit log answer. */
export type AdminAuditListResponse = z.infer<typeof adminAuditListResponseSchema>;
