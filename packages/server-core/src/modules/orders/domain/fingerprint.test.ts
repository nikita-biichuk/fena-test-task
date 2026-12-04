import { describe, expect, it } from 'vitest';
import { generateAccessToken, hashAccessToken, tokenMatches } from './access-token';
import { quoteFingerprint, type FingerprintInput } from './fingerprint';

const base: FingerprintInput = {
  currency: 'GBP',
  country: 'GB',
  vatRatePercent: 20,
  couponCode: 'WELCOME10',
  lines: [
    { productId: 'a', quantity: 2, unitPriceMinor: 1000 },
    { productId: 'b', quantity: 1, unitPriceMinor: 500 },
  ],
  discountMinor: 250,
  totalMinor: 2700,
};

describe('quoteFingerprint', () => {
  it('is a SHA-256 hex string, and the same for the same quote', () => {
    expect(quoteFingerprint(base)).toMatch(/^[0-9a-f]{64}$/);
    expect(quoteFingerprint({ ...base })).toBe(quoteFingerprint(base));
  });

  it('does not depend on the order of the lines', () => {
    expect(quoteFingerprint({ ...base, lines: [...base.lines].reverse() })).toBe(
      quoteFingerprint(base),
    );
  });

  it.each([
    ['a quantity', { lines: [{ ...base.lines[0]!, quantity: 3 }, base.lines[1]!] }],
    ['a unit price', { lines: [{ ...base.lines[0]!, unitPriceMinor: 1001 }, base.lines[1]!] }],
    ['a product', { lines: [{ ...base.lines[0]!, productId: 'z' }, base.lines[1]!] }],
    ['the VAT rate', { vatRatePercent: 23 }],
    ['the coupon', { couponCode: 'OTHER10' }],
    ['a dropped coupon', { couponCode: null }],
    ['the discount', { discountMinor: 251 }],
    ['the total', { totalMinor: 2701 }],
    ['the currency', { currency: 'EUR' as const }],
    ['the country', { country: 'IE' as const }],
  ])('changes when %s changes', (_what, change) => {
    expect(quoteFingerprint({ ...base, ...change })).not.toBe(quoteFingerprint(base));
  });

  it('tells apart a price change plus a dropped coupon that leave the same total', () => {
    const withCoupon = { ...base, discountMinor: 100, totalMinor: 1000 };
    const repriced = {
      ...base,
      couponCode: null,
      discountMinor: 0,
      totalMinor: 1000,
      lines: [{ productId: 'a', quantity: 2, unitPriceMinor: 500 }],
    };
    expect(withCoupon.totalMinor).toBe(repriced.totalMinor);
    expect(quoteFingerprint(withCoupon)).not.toBe(quoteFingerprint(repriced));
  });
});

describe('order access token', () => {
  it('is random, URL safe and stored only as a hash', () => {
    const token = generateAccessToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateAccessToken()).not.toBe(token);
    expect(hashAccessToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAccessToken(token)).not.toContain(token);
  });

  it('matches only its own hash', () => {
    const token = generateAccessToken();
    const hash = hashAccessToken(token);
    expect(tokenMatches(token, hash)).toBe(true);
    expect(tokenMatches(generateAccessToken(), hash)).toBe(false);
    expect(tokenMatches('', hash)).toBe(false);
    expect(tokenMatches(token, 'not hex')).toBe(false);
  });
});
