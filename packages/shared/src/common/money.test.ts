import { describe, expect, it } from 'vitest';
import { addVat, formatMoney, mulDivHalfUp, priceIn, vatOf, CURRENCY_BY_COUNTRY } from '../index';

describe('mulDivHalfUp', () => {
  it('rounds exact halves up and everything else to the nearest', () => {
    expect(mulDivHalfUp(5, 1, 2)).toBe(3); // 2.5
    expect(mulDivHalfUp(3, 1, 2)).toBe(2); // 1.5
    expect(mulDivHalfUp(7, 1, 3)).toBe(2); // 2.33
    expect(mulDivHalfUp(8, 1, 3)).toBe(3); // 2.67
    expect(mulDivHalfUp(0, 1, 3)).toBe(0);
  });

  it('stays exact where a float product would not', () => {
    // 2e12 pence times 9999 basis points is above 2^53.
    expect(mulDivHalfUp(2_000_000_000_001, 9999, 10_000)).toBe(1_999_800_000_001);
  });

  it('rejects fractions, negatives and a zero denominator', () => {
    expect(() => mulDivHalfUp(1.5, 1, 2)).toThrow(RangeError);
    expect(() => mulDivHalfUp(-1, 1, 2)).toThrow(RangeError);
    expect(() => mulDivHalfUp(1, 1, 0)).toThrow(RangeError);
  });
});

describe('VAT', () => {
  it('charges GB 20% and IE 23% half up', () => {
    expect(vatOf(12900, 20)).toBe(2580);
    expect(vatOf(499, 20)).toBe(100); // 99.8
    expect(vatOf(549, 23)).toBe(126); // 126.27
    expect(vatOf(150, 23)).toBe(35); // 34.5 is a half, so up
  });

  it('adds VAT to a net amount', () => {
    expect(addVat(12900, 20)).toBe(15480);
    expect(addVat(14900, 23)).toBe(18327);
  });

  it('handles a rate with decimals', () => {
    expect(vatOf(1000, 12.5)).toBe(125);
  });
});

describe('price list and formatting', () => {
  it('picks the price of the currency, or null when it is missing', () => {
    expect(priceIn({ gbpMinor: 100, eurMinor: 120 }, 'EUR')).toBe(120);
    expect(priceIn({ gbpMinor: 100 }, 'EUR')).toBeNull();
    expect(priceIn({ eurMinor: 0 }, 'EUR')).toBe(0);
  });

  it('maps each country to its currency', () => {
    expect(CURRENCY_BY_COUNTRY).toEqual({ GB: 'GBP', IE: 'EUR' });
  });

  it('formats minor units for display', () => {
    expect(formatMoney(12900, 'GBP')).toBe('£129.00');
    expect(formatMoney(14905, 'EUR')).toBe('€149.05');
    expect(formatMoney(5, 'GBP')).toBe('£0.05');
  });
});
