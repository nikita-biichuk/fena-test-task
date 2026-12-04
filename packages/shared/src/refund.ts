import { z } from 'zod';
import { CURRENCIES } from './customer';

/** Every status of a refund. `rejected` and `refunded` are final. */
export const REFUND_STATUSES = [
  'requested',
  'approved',
  'rejected',
  'processing',
  'refunded',
  'refund_failed',
] as const;

/** One refund status. */
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/**
 * The statuses a customer is told about. A failed attempt stays internal (an admin retries it), so
 * to the customer a `refund_failed` refund still reads as `processing`.
 */
export const CUSTOMER_REFUND_STATUSES = [
  'requested',
  'approved',
  'rejected',
  'processing',
  'refunded',
] as const;

/** One refund status as a customer sees it. */
export type CustomerRefundStatus = (typeof CUSTOMER_REFUND_STATUSES)[number];

/** The outcome an admin picks with the two simulation buttons. The mock provider produces it. */
export const REFUND_SIMULATED_OUTCOMES = ['success', 'failure'] as const;

/** One simulated refund outcome. */
export type RefundSimulatedOutcome = (typeof REFUND_SIMULATED_OUTCOMES)[number];

/** Why the mock provider failed a refund. Stored on the refund and shown to admins only. */
export const REFUND_FAILURE_REASONS = [
  'provider_unavailable',
  'insufficient_balance',
  'processing_error',
] as const;

/** One reason a refund attempt failed. */
export type RefundFailureReason = (typeof REFUND_FAILURE_REASONS)[number];

/** What each refund failure reason is called on screen. */
export const REFUND_FAILURE_LABELS: Record<RefundFailureReason, string> = {
  provider_unavailable: 'Provider unavailable',
  insufficient_balance: 'Insufficient balance',
  processing_error: 'Processing error',
};

/** Longest rejection reason an admin may write. */
export const REFUND_REASON_MAX_LENGTH = 500;

/** Stable error codes of the refund flow. Web and tests depend on them. */
export const REFUND_ERROR_CODES = [
  'REFUND_ORDER_NOT_PAID',
  'REFUND_ALREADY_EXISTS',
  'REFUND_WINDOW_CLOSED',
  'REFUND_INVALID_TRANSITION',
] as const;

/** One error code of the refund flow. */
export type RefundErrorCode = (typeof REFUND_ERROR_CODES)[number];

/** Body of a refund request: empty, a refund is always the full order total. */
export const requestRefundBodySchema = z.strictObject({});

/** Body of a rejection: the reason is required and goes to the customer in the email. */
export const rejectRefundRequestSchema = z.strictObject({
  reason: z.string().trim().min(1).max(REFUND_REASON_MAX_LENGTH),
});

/** Type of the rejection body. */
export type RejectRefundRequest = z.infer<typeof rejectRefundRequestSchema>;

/** Body of the simulate button: which outcome the mock provider should produce. */
export const simulateRefundRequestSchema = z.strictObject({
  outcome: z.enum(REFUND_SIMULATED_OUTCOMES),
});

/** Type of the simulate body. */
export type SimulateRefundRequest = z.infer<typeof simulateRefundRequestSchema>;

const minor = z.number().int().min(0);

/** A refund as its customer sees it: no internal failure, no admin. */
export const customerRefundSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  amountMinor: minor,
  currency: z.enum(CURRENCIES),
  status: z.enum(CUSTOMER_REFUND_STATUSES),
  /** Why it was rejected, set only for a rejected refund. */
  rejectionReason: z.string().nullable(),
  requestedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

/** Type of a refund as a customer sees it. */
export type CustomerRefund = z.infer<typeof customerRefundSchema>;

/** Answer of a refund request. */
export const refundResponseSchema = z.object({ refund: customerRefundSchema });

/** Type of the refund request answer. */
export type RefundResponse = z.infer<typeof refundResponseSchema>;

/** Answer of "the refund of this order": its open or completed refund, else its latest rejected one, else none. */
export const orderRefundResponseSchema = z.object({ refund: customerRefundSchema.nullable() });

/** Type of the order refund answer. */
export type OrderRefundResponse = z.infer<typeof orderRefundResponseSchema>;

/** Answer of the customer's refund requests, newest first. */
export const refundListResponseSchema = z.object({
  refunds: z.array(customerRefundSchema),
  /** True when older requests exist beyond this page (ask for the next `page`). */
  hasMore: z.boolean(),
});

/** Type of the customer's refund requests answer. */
export type RefundListResponse = z.infer<typeof refundListResponseSchema>;

/** A refund as an admin sees it in the queue, with the customer and what the simulation did. */
export const adminRefundSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  customer: z.object({ id: z.string(), name: z.string(), email: z.string() }),
  amountMinor: minor,
  currency: z.enum(CURRENCIES),
  status: z.enum(REFUND_STATUSES),
  rejectionReason: z.string().nullable(),
  /** The outcome picked for the current or last attempt, else null. */
  simulatedOutcome: z.enum(REFUND_SIMULATED_OUTCOMES).nullable(),
  /** Why the last attempt failed, set only while the refund is `refund_failed`. */
  failureReason: z.enum(REFUND_FAILURE_REASONS).nullable(),
  /** How many times the refund went to `processing`. */
  attempts: z.number().int().min(0),
  requestedAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

/** Type of a refund as an admin sees it. */
export type AdminRefund = z.infer<typeof adminRefundSchema>;

/** The filter values of the admin queue: one status, or `open` for everything not final. */
export const ADMIN_REFUND_FILTERS = ['open', ...REFUND_STATUSES] as const;

/** One value of the admin queue filter. */
export type AdminRefundFilter = (typeof ADMIN_REFUND_FILTERS)[number];

/** Largest page of the admin queue. */
export const ADMIN_REFUND_MAX_PAGE_SIZE = 100;

/** Query of the admin queue: an optional filter and the page. No filter lists every refund. */
export const adminRefundListQuerySchema = z.object({
  status: z.enum(ADMIN_REFUND_FILTERS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(ADMIN_REFUND_MAX_PAGE_SIZE).default(20),
});

/** Type of the admin queue query, after defaults. */
export type AdminRefundListQuery = z.infer<typeof adminRefundListQuerySchema>;

/** Answer of the admin queue. `total` counts every refund the filter matches. */
export const adminRefundListResponseSchema = z.object({
  refunds: z.array(adminRefundSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
});

/** Type of the admin queue answer. */
export type AdminRefundListResponse = z.infer<typeof adminRefundListResponseSchema>;

/** Answer of an admin action on a refund: the refund after it. */
export const adminRefundResponseSchema = z.object({ refund: adminRefundSchema });

/** Type of the admin action answer. */
export type AdminRefundResponse = z.infer<typeof adminRefundResponseSchema>;
