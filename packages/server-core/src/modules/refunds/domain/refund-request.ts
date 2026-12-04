import type { OrderPaymentStatus, RefundErrorCode } from '@fena-test-task/shared';

/** The reasons a refund request is refused. */
export type RefundRefusal = Exclude<RefundErrorCode, 'REFUND_INVALID_TRANSITION'>;

/** What the refund request rules need to know. The times are the database clock's. */
export interface RefundRequestFacts {
  orderStatus: OrderPaymentStatus;
  /** Whether the order already has a refund that is not rejected (open or completed). */
  hasActiveRefund: boolean;
  /** When the order was paid. */
  paidAt: Date | null;
  /** The database clock right now. */
  now: Date;
  /** The `refundWindowDays` setting at the moment of the request. */
  windowDays: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment the refund window of an order paid at `paidAt` closes. */
export function refundWindowClosesAt(paidAt: Date, windowDays: number): Date {
  return new Date(paidAt.getTime() + windowDays * DAY_MS);
}

/** True while `now` is inside the refund window (the closing moment itself still counts). */
export function isWithinRefundWindow(paidAt: Date, now: Date, windowDays: number): boolean {
  return now.getTime() <= refundWindowClosesAt(paidAt, windowDays).getTime();
}

/**
 * Why a refund cannot be requested, or `null` when it can. Checked in this order: the order must
 * not have an open or completed refund (an order that is already `refunded` has its refund, so it
 * answers "already exists"), it must be paid, and the payment must be inside the window.
 */
export function refundRequestRefusal(facts: RefundRequestFacts): RefundRefusal | null {
  if (facts.hasActiveRefund || facts.orderStatus === 'refunded') return 'REFUND_ALREADY_EXISTS';
  if (facts.orderStatus !== 'paid' || !facts.paidAt) return 'REFUND_ORDER_NOT_PAID';
  if (!isWithinRefundWindow(facts.paidAt, facts.now, facts.windowDays)) {
    return 'REFUND_WINDOW_CLOSED';
  }
  return null;
}
