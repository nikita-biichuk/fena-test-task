import { describe, expect, it } from 'vitest';
import {
  couponMatchesAnyLine,
  couponRefusal,
  normalizeCouponCode,
  type CouponCheck,
} from './coupon-rules';

const usable: CouponCheck = {
  coupon: { category: null, maxRedemptions: null, expired: false },
  assignedToCustomer: true,
  lineCategories: ['furniture'],
  activeRedemptions: 0,
};

describe('couponRefusal', () => {
  it('accepts a coupon that is known, assigned, live, matching and not used up', () => {
    expect(couponRefusal(usable)).toBeNull();
  });

  it('refuses an unknown code', () => {
    expect(couponRefusal({ ...usable, coupon: null })).toBe('COUPON_UNKNOWN');
  });

  it('refuses a coupon assigned to another customer', () => {
    expect(couponRefusal({ ...usable, assignedToCustomer: false })).toBe('COUPON_NOT_ASSIGNED');
  });

  it('refuses an expired coupon', () => {
    expect(couponRefusal({ ...usable, coupon: { ...usable.coupon!, expired: true } })).toBe(
      'COUPON_EXPIRED',
    );
  });

  it('refuses a category coupon when no line matches', () => {
    expect(
      couponRefusal({
        ...usable,
        coupon: { ...usable.coupon!, category: 'electronics' },
        lineCategories: ['furniture', null],
      }),
    ).toBe('COUPON_NO_MATCHING_LINES');
  });

  it('accepts a category coupon when one line matches', () => {
    expect(
      couponRefusal({
        ...usable,
        coupon: { ...usable.coupon!, category: 'furniture' },
        lineCategories: ['electronics', 'furniture'],
      }),
    ).toBeNull();
  });

  it('refuses a coupon with no redemptions left, but not one with one left', () => {
    const limited = { ...usable.coupon!, maxRedemptions: 2 };
    expect(couponRefusal({ ...usable, coupon: limited, activeRedemptions: 2 })).toBe(
      'COUPON_EXHAUSTED',
    );
    expect(couponRefusal({ ...usable, coupon: limited, activeRedemptions: 1 })).toBeNull();
  });

  it('does not reveal that a coupon someone else holds is expired or used up', () => {
    expect(
      couponRefusal({
        ...usable,
        coupon: { category: null, maxRedemptions: 1, expired: true },
        assignedToCustomer: false,
        activeRedemptions: 1,
      }),
    ).toBe('COUPON_NOT_ASSIGNED');
  });
});

describe('couponMatchesAnyLine and codes', () => {
  it('a coupon with no category matches any non empty cart', () => {
    expect(couponMatchesAnyLine(null, [null])).toBe(true);
    expect(couponMatchesAnyLine(null, [])).toBe(false);
  });

  it('normalises codes the way they are stored', () => {
    expect(normalizeCouponCode('  welcome10 ')).toBe('WELCOME10');
  });
});
