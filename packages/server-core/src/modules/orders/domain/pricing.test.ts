import { describe, expect, it } from 'vitest';
import { priceOrder, type PricingLine } from './pricing';

const line = (overrides: Partial<PricingLine> = {}): PricingLine => ({
  productId: 'p1',
  name: 'Thing',
  category: null,
  icon: null,
  unitPriceMinor: 10000,
  quantity: 1,
  ...overrides,
});

describe('priceOrder: currencies and VAT', () => {
  it('prices a GBP order with GB VAT of 20%', () => {
    const { lines, totals } = priceOrder({
      lines: [line({ unitPriceMinor: 12900, quantity: 2 })],
      vatRatePercent: 20,
      coupon: null,
    });
    expect(lines[0]).toMatchObject({
      subtotalMinor: 25800,
      discountMinor: 0,
      netMinor: 25800,
      vatMinor: 5160,
      totalMinor: 30960,
    });
    expect(totals).toEqual({
      subtotalMinor: 25800,
      discountMinor: 0,
      netMinor: 25800,
      vatMinor: 5160,
      totalMinor: 30960,
    });
  });

  it('prices a EUR order with IE VAT of 23%', () => {
    const { totals } = priceOrder({
      lines: [line({ unitPriceMinor: 14900 })],
      vatRatePercent: 23,
      coupon: null,
    });
    expect(totals).toMatchObject({ netMinor: 14900, vatMinor: 3427, totalMinor: 18327 });
  });

  it('a rate of 0 charges no VAT', () => {
    const { totals } = priceOrder({ lines: [line()], vatRatePercent: 0, coupon: null });
    expect(totals).toMatchObject({ vatMinor: 0, totalMinor: 10000 });
  });
});

describe('priceOrder: rounding', () => {
  it('rounds VAT half up: 34.5 becomes 35', () => {
    const { lines } = priceOrder({
      lines: [line({ unitPriceMinor: 150 })],
      vatRatePercent: 23,
      coupon: null,
    });
    expect(lines[0]?.vatMinor).toBe(35);
  });

  it('rounds the discount half up: 10.5 becomes 11', () => {
    const { lines } = priceOrder({
      lines: [line({ unitPriceMinor: 105 })],
      vatRatePercent: 20,
      coupon: { discountPercentage: 10, category: null },
    });
    expect(lines[0]).toMatchObject({ discountMinor: 11, netMinor: 94 });
  });

  it('rounds every line on its own and then sums, not the sum of the lines', () => {
    // 2p at 20% is 0.4p of VAT: 0 on each line. VAT on the 6p sum would be 1.2p, so 1.
    const { totals } = priceOrder({
      lines: ['a', 'b', 'c'].map((productId) => line({ productId, unitPriceMinor: 2 })),
      vatRatePercent: 20,
      coupon: null,
    });
    expect(totals.vatMinor).toBe(0);
    expect(totals.totalMinor).toBe(6);
  });

  it('keeps the line total authoritative: it may differ by a penny from unit price times quantity', () => {
    const { lines } = priceOrder({
      lines: [line({ unitPriceMinor: 499, quantity: 3 })],
      vatRatePercent: 20,
      coupon: null,
    });
    // The shown unit price is 499 + 100 = 599, and 3 x 599 = 1797, but the line is 1497 + 299.
    expect(lines[0]?.totalMinor).toBe(1796);
  });

  it('keeps totals as integers and the identities exact', () => {
    const { lines, totals } = priceOrder({
      lines: [
        line({ productId: 'a', unitPriceMinor: 1999, quantity: 7 }),
        line({ productId: 'b', unitPriceMinor: 333, quantity: 3, category: 'furniture' }),
      ],
      vatRatePercent: 23,
      coupon: { discountPercentage: 15, category: 'furniture' },
    });
    for (const amount of Object.values(totals)) expect(Number.isInteger(amount)).toBe(true);
    expect(totals.netMinor).toBe(totals.subtotalMinor - totals.discountMinor);
    expect(totals.totalMinor).toBe(totals.netMinor + totals.vatMinor);
    expect(totals.totalMinor).toBe(lines.reduce((sum, l) => sum + l.totalMinor, 0));
  });
});

describe('priceOrder: discount before VAT', () => {
  it('takes the discount off the net amount and charges VAT on what is left', () => {
    const { lines } = priceOrder({
      lines: [line({ unitPriceMinor: 1005 })],
      vatRatePercent: 20,
      coupon: { discountPercentage: 10, category: null },
    });
    // discount 100.5 -> 101, net 904, VAT on 904 = 180.8 -> 181
    expect(lines[0]).toMatchObject({
      subtotalMinor: 1005,
      discountMinor: 101,
      netMinor: 904,
      vatMinor: 181,
      totalMinor: 1085,
    });
  });

  it('a 100% coupon leaves nothing to pay', () => {
    const { totals } = priceOrder({
      lines: [line()],
      vatRatePercent: 20,
      coupon: { discountPercentage: 100, category: null },
    });
    expect(totals).toMatchObject({ discountMinor: 10000, netMinor: 0, vatMinor: 0, totalMinor: 0 });
  });
});

describe('priceOrder: category coupons', () => {
  const lines = [
    line({ productId: 'sofa', name: 'Sofa', category: 'furniture', unitPriceMinor: 80000 }),
    line({ productId: 'tv', name: 'TV', category: 'electronics', unitPriceMinor: 50000 }),
    line({ productId: 'bag', name: 'Bag', category: null, unitPriceMinor: 500 }),
  ];

  it('a furniture coupon discounts only the furniture line', () => {
    const priced = priceOrder({
      lines,
      vatRatePercent: 20,
      coupon: { discountPercentage: 20, category: 'furniture' },
    });
    expect(priced.lines.map((l) => l.discountMinor)).toEqual([16000, 0, 0]);
    expect(priced.totals.discountMinor).toBe(16000);
  });

  it('a coupon with no category discounts every line', () => {
    const priced = priceOrder({
      lines,
      vatRatePercent: 20,
      coupon: { discountPercentage: 10, category: null },
    });
    expect(priced.lines.map((l) => l.discountMinor)).toEqual([8000, 5000, 50]);
  });

  it('never discounts a line with no category by a category coupon', () => {
    const priced = priceOrder({
      lines: [lines[2] as PricingLine],
      vatRatePercent: 20,
      coupon: { discountPercentage: 20, category: 'furniture' },
    });
    expect(priced.totals.discountMinor).toBe(0);
  });
});

describe('priceOrder: guards', () => {
  it('refuses fractional prices and non positive quantities', () => {
    expect(() =>
      priceOrder({ lines: [line({ unitPriceMinor: 10.5 })], vatRatePercent: 20, coupon: null }),
    ).toThrow(RangeError);
    expect(() =>
      priceOrder({ lines: [line({ quantity: 0 })], vatRatePercent: 20, coupon: null }),
    ).toThrow(RangeError);
  });
});
