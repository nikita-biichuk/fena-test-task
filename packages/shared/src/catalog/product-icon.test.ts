import { describe, expect, it } from 'vitest';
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
