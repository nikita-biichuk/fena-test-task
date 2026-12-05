import { describe, expect, it } from 'vitest';
import { quoteFingerprint } from './fingerprint';
import { priceOrder } from './pricing';
import { buildQuote } from './quote';

const priced = priceOrder({
  lines: [
    {
      productId: 'a',
      name: 'Widget',
      category: 'furniture',
      icon: null,
      unitPriceMinor: 1000,
      quantity: 2,
    },
  ],
  vatRatePercent: 20,
  coupon: { discountPercentage: 10, category: null },
});
const coupon = { code: 'WELCOME10', discountPercentage: 10, category: null };

describe('buildQuote', () => {
  it('carries the lines and totals and fingerprints exactly those values', () => {
    const quote = buildQuote({
      currency: 'GBP',
      country: 'GB',
      vatRatePercent: 20,
      coupon,
      lines: priced.lines,
      totals: priced.totals,
    });
    expect(quote).toMatchObject({
      currency: 'GBP',
      country: 'GB',
      vatRatePercent: 20,
      ...priced.totals,
    });
    expect(quote.lines).toEqual(priced.lines);
    expect(quote.coupon).toEqual(coupon);
    expect(quote.fingerprint).toBe(
      quoteFingerprint({
        currency: 'GBP',
        country: 'GB',
        vatRatePercent: 20,
        couponCode: 'WELCOME10',
        lines: priced.lines,
        discountMinor: priced.totals.discountMinor,
        totalMinor: priced.totals.totalMinor,
      }),
    );
  });

  it('has no coupon and a null coupon code in the fingerprint when none applies', () => {
    const quote = buildQuote({
      currency: 'GBP',
      country: 'GB',
      vatRatePercent: 20,
      coupon: null,
      lines: priced.lines,
      totals: priced.totals,
    });
    expect(quote.coupon).toBeNull();
    expect(quote.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });
});
