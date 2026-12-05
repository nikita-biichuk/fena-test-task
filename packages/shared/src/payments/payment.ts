import { z } from 'zod';
import { COUPON_ERROR_CODES, orderItemInputSchema, orderSchema } from '../orders/order';

/** How a payment attempt ended. Each attempt is its own row. */
export const PAYMENT_OUTCOMES = ['succeeded', 'failed'] as const;

/** One payment attempt outcome. */
export type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];

/** Why the mock provider declined a payment. Stored on the attempt and shown to the customer. */
export const PAYMENT_FAILURE_REASONS = [
  'card_declined',
  'insufficient_funds',
  'expired_card',
  'processing_error',
] as const;

/** One reason a payment attempt failed. */
export type PaymentFailureReason = (typeof PAYMENT_FAILURE_REASONS)[number];

/** What each failure reason is called on screen. */
export const PAYMENT_FAILURE_LABELS: Record<PaymentFailureReason, string> = {
  card_declined: 'Card declined',
  insufficient_funds: 'Insufficient funds',
  expired_card: 'Card expired',
  processing_error: 'Processing error',
};

/** The result the simulated payment buttons ask the mock provider for. */
export const SIMULATED_PAYMENT_RESULTS = ['success', 'failure'] as const;

/** Name of the header that carries the idempotency key of a pay request. */
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

/** How a key may look: 8 to 128 letters, digits and `_ . : -`. A random UUID fits. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,128}$/;

/** Stable error codes of the payment flow. Web and tests depend on them. */
export const PAYMENT_ERROR_CODES = [
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_INVALID',
  'IDEMPOTENCY_KEY_REUSED',
  'REQUEST_IN_PROGRESS',
  'ORDER_ALREADY_PAID',
  'ORDER_EXPIRED',
] as const;

/** One error code of the payment flow. */
export type PaymentErrorCode = (typeof PAYMENT_ERROR_CODES)[number];

/** Body of a pay request: which result the simulation should produce. */
export const payOrderRequestSchema = z.object({
  simulate: z.enum(SIMULATED_PAYMENT_RESULTS),
});

/** Type of the pay request body. */
export type PayOrderRequest = z.infer<typeof payOrderRequestSchema>;

/** Answer of a pay request: how the attempt ended, why if it failed, and the order after it. */
export const payOrderResponseSchema = z.object({
  outcome: z.enum(PAYMENT_OUTCOMES),
  reason: z.enum(PAYMENT_FAILURE_REASONS).nullable(),
  order: orderSchema,
});

/** Type of the pay answer. */
export type PayOrderResponse = z.infer<typeof payOrderResponseSchema>;

/** One payment attempt, as the customer sees it in "My payments". */
export const paymentAttemptSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  amountMinor: z.number().int().min(0),
  currency: orderSchema.shape.currency,
  outcome: z.enum(PAYMENT_OUTCOMES),
  reason: z.enum(PAYMENT_FAILURE_REASONS).nullable(),
  createdAt: z.iso.datetime(),
});

/** Type of one payment attempt. */
export type PaymentAttempt = z.infer<typeof paymentAttemptSchema>;

/** Answer of "My payments", newest first. */
export const paymentListResponseSchema = z.object({
  payments: z.array(paymentAttemptSchema),
  /** True when older attempts exist beyond this page (ask for the next `page`). */
  hasMore: z.boolean(),
});

/** Type of the "My payments" answer. */
export type PaymentListResponse = z.infer<typeof paymentListResponseSchema>;

/** What the order timeline shows. */
export const ORDER_TIMELINE_KINDS = [
  'created',
  'payment_attempt',
  'paid',
  'expired',
  'confirmation_email_sent',
  'refund_requested',
  'refund_approved',
  'refund_rejected',
  'refunded',
] as const;

/** One kind of timeline entry. */
export type OrderTimelineKind = (typeof ORDER_TIMELINE_KINDS)[number];

/**
 * One timeline entry: a time, a label, and for payment attempts the outcome and failure reason.
 * Strict on purpose: nothing else (IPs, user agents, request IDs, error details) may ever be added.
 */
export const orderTimelineEntrySchema = z.strictObject({
  at: z.iso.datetime(),
  kind: z.enum(ORDER_TIMELINE_KINDS),
  label: z.string(),
  outcome: z.enum(PAYMENT_OUTCOMES).optional(),
  reason: z.enum(PAYMENT_FAILURE_REASONS).optional(),
});

/** Type of one timeline entry. */
export type OrderTimelineEntry = z.infer<typeof orderTimelineEntrySchema>;

/** Answer of the order timeline, oldest first. */
export const orderTimelineResponseSchema = z.object({
  entries: z.array(orderTimelineEntrySchema),
});

/** Type of the order timeline answer. */
export type OrderTimelineResponse = z.infer<typeof orderTimelineResponseSchema>;

/** Why a line of an expired order was left out of a reorder. */
export const REORDER_REMOVED_REASONS = ['not_sold', 'no_price', 'out_of_stock'] as const;

/** One reason a reorder left a line out. */
export type ReorderRemovedReason = (typeof REORDER_REMOVED_REASONS)[number];

/** One thing the reorder changed compared with the expired order, told to the customer. */
export const reorderChangeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('removed'),
    productId: z.string(),
    name: z.string(),
    reason: z.enum(REORDER_REMOVED_REASONS),
  }),
  z.object({
    kind: z.literal('reduced'),
    productId: z.string(),
    name: z.string(),
    from: z.number().int().min(1),
    to: z.number().int().min(1),
  }),
  z.object({
    kind: z.literal('coupon_dropped'),
    code: z.string(),
    reason: z.enum(COUPON_ERROR_CODES),
  }),
]);

/** Type of one reorder change. */
export type ReorderChange = z.infer<typeof reorderChangeSchema>;

/**
 * Answer of a reorder: the cart to fill (product and quantity only, never prices), the email of
 * the order (so a guest's checkout is pre filled), the coupon still eligible, and what changed.
 * The customer sees a fresh quote at checkout before anything is placed.
 */
export const reorderResponseSchema = z.object({
  items: z.array(orderItemInputSchema),
  email: z.string(),
  couponCode: z.string().nullable(),
  changes: z.array(reorderChangeSchema),
});

/** Type of the reorder answer. */
export type ReorderResponse = z.infer<typeof reorderResponseSchema>;
