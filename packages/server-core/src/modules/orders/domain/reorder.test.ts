import { describe, expect, it } from 'vitest';
import { planReorder, type ReorderProduct } from './reorder';

const product = (id: string, overrides: Partial<ReorderProduct> = {}): ReorderProduct => ({
  id,
  inStock: 10,
  allowSellingWhenOutOfStock: false,
  category: null,
  priceList: { gbpMinor: 1000, eurMinor: 1200 },
  ...overrides,
});
const lines = (...items: [string, number][]) =>
  items.map(([productId, quantity]) => ({
    productId,
    productName: `Product ${productId}`,
    quantity,
  }));
const catalog = (...items: ReorderProduct[]) => new Map(items.map((item) => [item.id, item]));

describe('planReorder', () => {
  it('keeps every line that can still be bought, with the same quantity', () => {
    const plan = planReorder({
      lines: lines(['a', 2], ['b', 1]),
      products: catalog(product('a'), product('b')),
      currency: 'GBP',
      maxQuantityPerLine: 99,
    });
    expect(plan.items).toEqual([
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
    ]);
    expect(plan.changes).toEqual([]);
  });

  it('leaves out a product that is gone, unpriced in the currency, or out of stock', () => {
    const plan = planReorder({
      lines: lines(['gone', 1], ['eur-only', 1], ['empty', 1], ['ok', 1]),
      products: catalog(
        product('eur-only', { priceList: { eurMinor: 500 } }),
        product('empty', { inStock: 0 }),
        product('ok'),
      ),
      currency: 'GBP',
      maxQuantityPerLine: 99,
    });
    expect(plan.items).toEqual([{ productId: 'ok', quantity: 1 }]);
    expect(
      plan.changes.map((change) => (change.kind === 'removed' ? change.reason : null)),
    ).toEqual(['not_sold', 'no_price', 'out_of_stock']);
  });

  it('cuts a quantity to the stock left, and to the per line limit', () => {
    const plan = planReorder({
      lines: lines(['few', 5], ['many', 50]),
      products: catalog(product('few', { inStock: 2 }), product('many')),
      currency: 'GBP',
      maxQuantityPerLine: 20,
    });
    expect(plan.items).toEqual([
      { productId: 'few', quantity: 2 },
      { productId: 'many', quantity: 10 },
    ]);
    expect(plan.changes).toEqual([
      { kind: 'reduced', productId: 'few', name: 'Product few', from: 5, to: 2 },
      { kind: 'reduced', productId: 'many', name: 'Product many', from: 50, to: 10 },
    ]);
  });

  it('keeps a product that may be sold out of stock, up to the per line limit', () => {
    const plan = planReorder({
      lines: lines(['backorder', 3]),
      products: catalog(product('backorder', { inStock: 0, allowSellingWhenOutOfStock: true })),
      currency: 'GBP',
      maxQuantityPerLine: 99,
    });
    expect(plan.items).toEqual([{ productId: 'backorder', quantity: 3 }]);
  });
});
