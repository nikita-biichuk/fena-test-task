import { describe, expect, it } from 'vitest';
import { createProductRequestSchema } from './admin-shop';

describe('createProductRequestSchema', () => {
  const valid = {
    name: ' Desk Lamp ',
    shortDescription: 'A lamp.',
    priceList: { eurMinor: 500 },
    inStock: 3,
  };

  it('trims, and defaults the category, the icon and selling out of stock', () => {
    expect(createProductRequestSchema.parse(valid)).toEqual({
      name: 'Desk Lamp',
      shortDescription: 'A lamp.',
      category: null,
      icon: null,
      priceList: { eurMinor: 500 },
      inStock: 3,
      allowSellingWhenOutOfStock: false,
    });
  });

  it('needs a price in at least one currency, reported on priceList', () => {
    for (const priceList of [{}, { gbpMinor: null, eurMinor: null }]) {
      const result = createProductRequestSchema.safeParse({ ...valid, priceList });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(['priceList']);
    }
  });

  it('refuses an icon outside the list and unknown fields', () => {
    expect(createProductRequestSchema.safeParse({ ...valid, icon: 'nope' }).success).toBe(false);
    expect(createProductRequestSchema.safeParse({ ...valid, id: 'x' }).success).toBe(false);
  });
});
