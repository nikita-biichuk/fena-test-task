import { describe, expect, it } from 'vitest';
import { orderQueries } from './order-queries';

/** The timeline's stop condition, evaluated the way TanStack Query calls it. */
function intervalAfter(kind: string | undefined): number | false {
  const { refetchInterval } = orderQueries.timeline('order-1');
  const entries = kind ? [{ at: '2026-12-04T10:00:00.000Z', kind, label: kind }] : [];
  return (refetchInterval as (query: unknown) => number | false)({ state: { data: { entries } } });
}

describe('the order timeline polling', () => {
  it('keeps reading while the story can still change', () => {
    expect(intervalAfter('paid')).toBe(4000);
    expect(intervalAfter('refund_requested')).toBe(4000);
    expect(intervalAfter('refund_approved')).toBe(4000);
    expect(intervalAfter(undefined)).toBe(4000);
  });

  it('stops at an ending, a rejected refund included', () => {
    for (const kind of ['confirmation_email_sent', 'expired', 'refunded', 'refund_rejected']) {
      expect(intervalAfter(kind)).toBe(false);
    }
  });
});
