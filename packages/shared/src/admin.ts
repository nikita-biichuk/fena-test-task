import { z } from 'zod';
import {
  AUDIT_ACTOR_TYPES,
  AUDIT_CATEGORIES,
  AUDIT_OUTCOMES,
  AUDIT_TARGET_TYPES,
  auditMetadataSchema,
} from './audit';
import { CURRENCIES } from './customer';
import { EMAIL_TYPES } from './email';
import { orderSchema, ORDER_PAYMENT_STATUSES } from './order';
import { PAYMENT_FAILURE_REASONS, PAYMENT_OUTCOMES } from './payment';
import { adminRefundSchema } from './refund';

/** Largest page any admin list returns. */
export const ADMIN_MAX_PAGE_SIZE = 100;

/** Page size of an admin list when the request names none. */
export const ADMIN_DEFAULT_PAGE_SIZE = 20;

/** Which way an admin list is sorted. */
export const SORT_DIRECTIONS = ['asc', 'desc'] as const;

/** One sort direction. */
export type SortDirection = (typeof SORT_DIRECTIONS)[number];

/** The query members every admin list shares: the page, its size and the sort direction. */
export const pagingQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_MAX_PAGE_SIZE)
    .default(ADMIN_DEFAULT_PAGE_SIZE),
  dir: z.enum(SORT_DIRECTIONS).default('desc'),
};

/** The page members every admin list answer carries. `total` counts every row the filters match. */
export const pageInfoShape = {
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
};

/** Who an admin screen shows for a customer: the ID, the name and the email. */
export const adminPersonSchema = z.object({ id: z.string(), name: z.string(), email: z.string() });

/** Type of the person an admin screen shows for a customer. */
export type AdminPerson = z.infer<typeof adminPersonSchema>;

/** A calendar day such as `2026-12-04`. Days are read in UTC. */
const day = z.iso.date();

/** A search box value: trimmed, and an empty one means no search. */
export const searchText = z
  .string()
  .trim()
  .max(100)
  .transform((value) => (value === '' ? undefined : value))
  .optional();

// ---------------------------------------------------------------------------------------------
// Dashboard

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

/**
 * The dashboard numbers. `ordersByStatus` counts orders created in the window. `conversion` is
 * orders paid divided by orders paid plus expired, among orders created in the window (a refunded
 * order was paid). `refundRate` is orders refunded divided by orders paid, among orders paid in
 * the window. `failedEmails` is the outbox rows failed now. `revenue` is, per currency, the totals
 * of orders paid in the window minus the totals refunded in the window, VAT included, never summed
 * across currencies. A rate with nothing to divide by is `null`.
 */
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

// ---------------------------------------------------------------------------------------------
// Orders

/** The columns the admin orders list can sort by. */
export const ADMIN_ORDER_SORTS = ['createdAt', 'totalMinor', 'status', 'currency'] as const;

/** One sort column of the orders list. */
export type AdminOrderSort = (typeof ADMIN_ORDER_SORTS)[number];

/**
 * Query of the admin orders list: filters by status, currency and created date (both days
 * inclusive), a search by order ID (or its first characters) or by the customer email on the
 * order, a sort and a page. The server does all of it.
 */
export const adminOrderListQuerySchema = z.object({
  status: z.enum(ORDER_PAYMENT_STATUSES).optional(),
  currency: z.enum(CURRENCIES).optional(),
  from: day.optional(),
  to: day.optional(),
  search: searchText,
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
export const adminOrderListResponseSchema = z.object({
  orders: z.array(adminOrderListItemSchema),
  ...pageInfoShape,
});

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

/** Everything about one order for an admin: lines and totals, payment attempts, refund and the full timeline. */
export const adminOrderDetailSchema = z.object({
  order: orderSchema,
  customer: adminPersonSchema.nullable(),
  paidAt: z.iso.datetime().nullable(),
  payments: z.array(adminPaymentAttemptSchema),
  refund: adminRefundSchema.nullable(),
  /** Every audit row about the order, oldest first. */
  timeline: z.array(adminAuditEntrySchema),
});

/** Type of the admin order detail. */
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>;

// ---------------------------------------------------------------------------------------------
// Transactions (payment attempts)

/** The columns the transactions list can sort by. */
export const ADMIN_TRANSACTION_SORTS = ['createdAt', 'amountMinor', 'outcome'] as const;

/** One sort column of the transactions list. */
export type AdminTransactionSort = (typeof ADMIN_TRANSACTION_SORTS)[number];

/** Query of the transactions page: filters by outcome, currency and date, a search by order, a sort and a page. */
export const adminTransactionListQuerySchema = z.object({
  outcome: z.enum(PAYMENT_OUTCOMES).optional(),
  currency: z.enum(CURRENCIES).optional(),
  from: day.optional(),
  to: day.optional(),
  search: searchText,
  sort: z.enum(ADMIN_TRANSACTION_SORTS).default('createdAt'),
  ...pagingQueryShape,
});

/** Type of the transactions query, after defaults. */
export type AdminTransactionListQuery = z.infer<typeof adminTransactionListQuerySchema>;

/** Answer of the transactions list. */
export const adminTransactionListResponseSchema = z.object({
  transactions: z.array(adminPaymentAttemptSchema),
  ...pageInfoShape,
});

/** Type of the transactions list answer. */
export type AdminTransactionListResponse = z.infer<typeof adminTransactionListResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Failed emails

/** The columns the failed emails list can sort by. */
export const ADMIN_EMAIL_SORTS = ['failedAt', 'createdAt', 'attempts'] as const;

/** One sort column of the failed emails list. */
export type AdminEmailSort = (typeof ADMIN_EMAIL_SORTS)[number];

/** Query of the failed emails page: an optional type filter, a sort and a page. */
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
  target: z.object({ type: z.enum(AUDIT_TARGET_TYPES), id: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
  failedAt: z.iso.datetime().nullable(),
});

/** Type of one failed email. */
export type AdminFailedEmail = z.infer<typeof adminFailedEmailSchema>;

/** Answer of the failed emails list. */
export const adminEmailListResponseSchema = z.object({
  emails: z.array(adminFailedEmailSchema),
  ...pageInfoShape,
});

/** Type of the failed emails answer. */
export type AdminEmailListResponse = z.infer<typeof adminEmailListResponseSchema>;

/** Answer of a retry: the row after it went back to `pending`. */
export const adminEmailRetryResponseSchema = z.object({
  email: z.object({ id: z.string(), status: z.string() }),
});

/** Type of the retry answer. */
export type AdminEmailRetryResponse = z.infer<typeof adminEmailRetryResponseSchema>;

// ---------------------------------------------------------------------------------------------
// Audit log

/** Query of the audit log page: filters by category, actor, target and date, the sort direction (by time) and a page. */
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
  ...pagingQueryShape,
});

/** Type of the audit log query, after defaults. */
export type AdminAuditListQuery = z.infer<typeof adminAuditListQuerySchema>;

/** Answer of the audit log list. */
export const adminAuditListResponseSchema = z.object({
  entries: z.array(adminAuditEntrySchema),
  ...pageInfoShape,
});

/** Type of the audit log answer. */
export type AdminAuditListResponse = z.infer<typeof adminAuditListResponseSchema>;
