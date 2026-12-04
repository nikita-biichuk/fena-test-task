import { describe, expect, it } from 'vitest';
import { REFUND_STATUSES, type RefundStatus } from '@fena-test-task/shared';
import {
  allowedSources,
  blocksNewRefund,
  canTransition,
  customerStatusOf,
  OPEN_REFUND_STATUSES,
  REFUND_TRANSITIONS,
} from './refund-state';

describe('refund state machine', () => {
  const allowed: [RefundStatus, RefundStatus][] = [
    ['requested', 'approved'],
    ['requested', 'rejected'],
    ['approved', 'processing'],
    ['processing', 'refunded'],
    ['processing', 'refund_failed'],
    ['refund_failed', 'processing'],
  ];

  it('allows exactly the six documented transitions', () => {
    for (const from of REFUND_STATUSES) {
      for (const to of REFUND_STATUSES) {
        const expected = allowed.some(([a, b]) => a === from && b === to);
        expect(canTransition(from, to), `${from} to ${to}`).toBe(expected);
      }
    }
  });

  it('never leaves a final status', () => {
    expect(REFUND_TRANSITIONS.rejected).toEqual([]);
    expect(REFUND_TRANSITIONS.refunded).toEqual([]);
  });

  it('cannot skip approval: requested never goes straight to processing or refunded', () => {
    expect(canTransition('requested', 'processing')).toBe(false);
    expect(canTransition('requested', 'refunded')).toBe(false);
    expect(canTransition('approved', 'refunded')).toBe(false);
  });

  it('lists the statuses each guarded update may start from', () => {
    expect(allowedSources('approved')).toEqual(['requested']);
    expect(allowedSources('rejected')).toEqual(['requested']);
    expect(allowedSources('processing').sort()).toEqual(['approved', 'refund_failed']);
    expect(allowedSources('refunded')).toEqual(['processing']);
    expect(allowedSources('refund_failed')).toEqual(['processing']);
    expect(allowedSources('requested')).toEqual([]);
  });

  it('lets only a rejected refund stop blocking a new request', () => {
    expect(REFUND_STATUSES.filter((status) => !blocksNewRefund(status))).toEqual(['rejected']);
  });

  it('keeps final refunds out of the open filter', () => {
    expect(OPEN_REFUND_STATUSES).not.toContain('refunded');
    expect(OPEN_REFUND_STATUSES).not.toContain('rejected');
    expect(OPEN_REFUND_STATUSES).toContain('refund_failed');
  });

  it('shows a failed attempt to the customer as processing, and every other status as it is', () => {
    expect(customerStatusOf('refund_failed')).toBe('processing');
    for (const status of REFUND_STATUSES.filter((s) => s !== 'refund_failed')) {
      expect(customerStatusOf(status)).toBe(status);
    }
  });
});
