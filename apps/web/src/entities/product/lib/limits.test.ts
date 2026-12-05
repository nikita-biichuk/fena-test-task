import { describe, expect, it } from 'vitest';
import { maxAddable } from './limits';

const product = (
  inStock: number,
  stockStatus: 'in_stock' | 'low_stock' | 'backorder',
  allowSellingWhenOutOfStock = false,
) => ({
  id: 'p',
  name: 'P',
  shortDescription: '',
  category: null,
  icon: null,
  stockStatus,
  inStock,
  allowSellingWhenOutOfStock,
  unitPriceMinor: 100,
  available: true,
  unavailableReason: null,
});

describe('maxAddable', () => {
  it('is capped by stock and by the per line limit', () => {
    expect(maxAddable(product(3, 'low_stock'), 99)).toBe(3);
    expect(maxAddable(product(500, 'in_stock'), 99)).toBe(99);
  });

  it('is only the per line limit when the product can be sold out of stock', () => {
    expect(maxAddable(product(0, 'backorder', true), 99)).toBe(99);
  });

  it('is not capped by a little remaining stock when selling out of stock is allowed', () => {
    expect(maxAddable(product(3, 'low_stock', true), 99)).toBe(99);
  });
});
