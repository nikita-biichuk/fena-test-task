import { describe, expect, it } from 'vitest';
import { addToLines, clampQuantity, countUnits, removeLine, setLineQuantity } from './cart-lines';

const cart = [
  { productId: 'a', quantity: 2 },
  { productId: 'b', quantity: 1 },
];

describe('cart lines', () => {
  it('adds a new product and tops up an existing one, never above the maximum', () => {
    expect(addToLines(cart, 'c', 1, 99)).toEqual([...cart, { productId: 'c', quantity: 1 }]);
    expect(addToLines(cart, 'a', 1, 99)[0]).toEqual({ productId: 'a', quantity: 3 });
    expect(addToLines(cart, 'a', 5, 4)[0]).toEqual({ productId: 'a', quantity: 4 });
  });

  it('sets a quantity between 1 and the maximum, whole numbers only', () => {
    expect(setLineQuantity(cart, 'a', 7, 99)[0]?.quantity).toBe(7);
    expect(setLineQuantity(cart, 'a', 0, 99)[0]?.quantity).toBe(1);
    expect(setLineQuantity(cart, 'a', 500, 99)[0]?.quantity).toBe(99);
    expect(clampQuantity(2.9, 99)).toBe(2);
    expect(clampQuantity(Number.NaN, 99)).toBe(1);
  });

  it('removes a product and counts units', () => {
    expect(removeLine(cart, 'a')).toEqual([{ productId: 'b', quantity: 1 }]);
    expect(countUnits(cart)).toBe(3);
    expect(countUnits([])).toBe(0);
  });
});
