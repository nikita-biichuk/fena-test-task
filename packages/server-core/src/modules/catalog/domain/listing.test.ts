import { describe, expect, it } from 'vitest';
import type { Product } from '@fena-test-task/shared';
import { hasStockFor, stockStatusOf } from './availability';
import { toListItem } from './listing';

const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  name: 'Oak Coffee Table',
  shortDescription: 'A table.',
  inStock: 25,
  allowSellingWhenOutOfStock: false,
  category: 'furniture',
  icon: null,
  priceList: { gbpMinor: 12900, eurMinor: 14900 },
  ...overrides,
});

describe('toListItem', () => {
  it('shows the unit price including VAT in the shopper currency, rounded half up', () => {
    expect(toListItem(product(), 'GBP', 20)).toMatchObject({
      unitPriceMinor: 15480,
      available: true,
    });
    expect(toListItem(product(), 'EUR', 23)).toMatchObject({
      unitPriceMinor: 18327,
      available: true,
    });
    // 499 + 20% = 598.8 -> 599, and 549 + 23% = 675.27 -> 675
    expect(toListItem(product({ priceList: { gbpMinor: 499 } }), 'GBP', 20).unitPriceMinor).toBe(
      599,
    );
    expect(toListItem(product({ priceList: { eurMinor: 549 } }), 'EUR', 23).unitPriceMinor).toBe(
      675,
    );
  });

  it('marks a product with no price in the currency unavailable', () => {
    const item = toListItem(product({ priceList: { gbpMinor: 89900 } }), 'EUR', 23);
    expect(item).toMatchObject({
      unitPriceMinor: null,
      available: false,
      unavailableReason: 'no_price',
    });
  });

  it('marks an out of stock product unavailable unless selling out of stock is allowed', () => {
    expect(toListItem(product({ inStock: 0 }), 'GBP', 20)).toMatchObject({
      stockStatus: 'out_of_stock',
      available: false,
      unavailableReason: 'out_of_stock',
    });
    expect(
      toListItem(product({ inStock: 0, allowSellingWhenOutOfStock: true }), 'GBP', 20),
    ).toMatchObject({ stockStatus: 'backorder', available: true, unavailableReason: null });
  });

  it('says whether the product can be ordered beyond its stock, also while units remain', () => {
    expect(
      toListItem(product({ inStock: 3, allowSellingWhenOutOfStock: true }), 'GBP', 20),
    ).toMatchObject({
      stockStatus: 'low_stock',
      allowSellingWhenOutOfStock: true,
    });
    expect(toListItem(product(), 'GBP', 20).allowSellingWhenOutOfStock).toBe(false);
  });

  it('never shows negative stock', () => {
    expect(
      toListItem(product({ inStock: -3, allowSellingWhenOutOfStock: true }), 'GBP', 20).inStock,
    ).toBe(0);
  });
});

describe('stock rules', () => {
  it('reads plenty, a few left, and none', () => {
    expect(stockStatusOf({ inStock: 6, allowSellingWhenOutOfStock: false })).toBe('in_stock');
    expect(stockStatusOf({ inStock: 5, allowSellingWhenOutOfStock: false })).toBe('low_stock');
    expect(stockStatusOf({ inStock: 1, allowSellingWhenOutOfStock: false })).toBe('low_stock');
    expect(stockStatusOf({ inStock: 0, allowSellingWhenOutOfStock: false })).toBe('out_of_stock');
  });

  it('needs enough units unless selling out of stock is allowed', () => {
    expect(hasStockFor({ inStock: 2, allowSellingWhenOutOfStock: false }, 2)).toBe(true);
    expect(hasStockFor({ inStock: 2, allowSellingWhenOutOfStock: false }, 3)).toBe(false);
    expect(hasStockFor({ inStock: 0, allowSellingWhenOutOfStock: true }, 99)).toBe(true);
  });
});
