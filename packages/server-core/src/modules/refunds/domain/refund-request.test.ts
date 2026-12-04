import { describe, expect, it } from 'vitest';
import {
  isWithinRefundWindow,
  refundRequestRefusal,
  refundWindowClosesAt,
  type RefundRequestFacts,
} from './refund-request';

const PAID_AT = new Date('2026-11-01T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const facts = (overrides: Partial<RefundRequestFacts> = {}): RefundRequestFacts => ({
  orderStatus: 'paid',
  hasActiveRefund: false,
  paidAt: PAID_AT,
  now: new Date(PAID_AT.getTime() + DAY),
  windowDays: 30,
  ...overrides,
});

describe('refund window', () => {
  it('closes windowDays after the payment', () => {
    expect(refundWindowClosesAt(PAID_AT, 30).toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });

  it('counts the closing moment itself as inside, and one millisecond later as outside', () => {
    const closes = refundWindowClosesAt(PAID_AT, 30);
    expect(isWithinRefundWindow(PAID_AT, closes, 30)).toBe(true);
    expect(isWithinRefundWindow(PAID_AT, new Date(closes.getTime() + 1), 30)).toBe(false);
  });

  it('follows the window value it is given', () => {
    const now = new Date(PAID_AT.getTime() + 10 * DAY);
    expect(isWithinRefundWindow(PAID_AT, now, 7)).toBe(false);
    expect(isWithinRefundWindow(PAID_AT, now, 30)).toBe(true);
  });
});

describe('refund request rules', () => {
  it('accepts a paid order inside the window with no refund yet', () => {
    expect(refundRequestRefusal(facts())).toBeNull();
  });

  it('refuses an order that is not paid', () => {
    expect(refundRequestRefusal(facts({ orderStatus: 'pending', paidAt: null }))).toBe(
      'REFUND_ORDER_NOT_PAID',
    );
    expect(refundRequestRefusal(facts({ orderStatus: 'expired', paidAt: null }))).toBe(
      'REFUND_ORDER_NOT_PAID',
    );
  });

  it('refuses an order that already has an open or completed refund', () => {
    expect(refundRequestRefusal(facts({ hasActiveRefund: true }))).toBe('REFUND_ALREADY_EXISTS');
  });

  it('answers "already exists" for an order that is already refunded, even past the window', () => {
    expect(
      refundRequestRefusal(
        facts({ orderStatus: 'refunded', now: new Date(PAID_AT.getTime() + 400 * DAY) }),
      ),
    ).toBe('REFUND_ALREADY_EXISTS');
  });

  it('refuses a payment outside the window', () => {
    expect(refundRequestRefusal(facts({ now: new Date(PAID_AT.getTime() + 31 * DAY) }))).toBe(
      'REFUND_WINDOW_CLOSED',
    );
  });

  it('reports an existing refund before the window', () => {
    expect(
      refundRequestRefusal(
        facts({ hasActiveRefund: true, now: new Date(PAID_AT.getTime() + 31 * DAY) }),
      ),
    ).toBe('REFUND_ALREADY_EXISTS');
  });
});
