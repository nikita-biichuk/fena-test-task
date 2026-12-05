import { describe, expect, it } from 'vitest';
import { createProductRequestSchema } from '../admin/admin-shop';
import { productSchema } from './product';
import { PRODUCT_ICON_KEYS, productIconKeySchema } from './product-icon';

describe('the curated icon list', () => {
  it('holds about thirty distinct kebab case keys', () => {
    expect(PRODUCT_ICON_KEYS.length).toBeGreaterThanOrEqual(25);
    expect(PRODUCT_ICON_KEYS.length).toBeLessThanOrEqual(35);
    expect(new Set(PRODUCT_ICON_KEYS).size).toBe(PRODUCT_ICON_KEYS.length);
    for (const key of PRODUCT_ICON_KEYS) expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('validates a write but lets a read carry any stored text', () => {
    expect(productIconKeySchema.safeParse('lamp').success).toBe(true);
    expect(productIconKeySchema.safeParse('retired-key').success).toBe(false);
    const stored = {
      id: 'p',
      name: 'P',
      shortDescription: 'x',
      inStock: 1,
      allowSellingWhenOutOfStock: false,
      category: null,
      icon: 'retired-key',
      priceList: {},
    };
    expect(productSchema.parse(stored).icon).toBe('retired-key');
  });
});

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
