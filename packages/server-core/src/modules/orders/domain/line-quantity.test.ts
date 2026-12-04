import { describe, expect, it } from 'vitest';
import { firstLineQuantityIssue } from './line-quantity';

describe('firstLineQuantityIssue', () => {
  it('is null when every line is within the cap', () => {
    expect(
      firstLineQuantityIssue(
        [
          { productId: 'a', quantity: 1 },
          { productId: 'b', quantity: 5 },
        ],
        5,
      ),
    ).toBeNull();
  });

  it('names the first line over the cap', () => {
    expect(
      firstLineQuantityIssue(
        [
          { productId: 'a', quantity: 1 },
          { productId: 'b', quantity: 6 },
          { productId: 'c', quantity: 9 },
        ],
        5,
      ),
    ).toEqual({
      path: 'items.1.quantity',
      message: 'You can order at most 5 of one product.',
    });
  });
});
