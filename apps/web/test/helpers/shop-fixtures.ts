import type { ProductListResponse, Quote } from '@fena-test-task/shared';

export const TABLE = '5f0f3a52-0000-4000-8000-000000000001';
export const DESK = '5f0f3a52-0000-4000-8000-000000000002';
export const MONITOR = '5f0f3a52-0000-4000-8000-000000000003';
export const LAMP = '5f0f3a52-0000-4000-8000-000000000004';

/** Puts lines in the browser cart before the page under test reads it. */
export const putInCart = (...lines: { productId: string; quantity: number }[]) =>
  localStorage.setItem('fena-test-task.cart.v1', JSON.stringify(lines));

/** One product of the shop list, in stock and on sale unless overridden. */
export const productItem = (id: string, name: string, overrides: Record<string, unknown> = {}) => ({
  id,
  name,
  shortDescription: `${name} description.`,
  category: 'furniture' as const,
  icon: null,
  stockStatus: 'in_stock' as const,
  inStock: 25,
  allowSellingWhenOutOfStock: false,
  unitPriceMinor: 15480,
  available: true,
  unavailableReason: null,
  ...overrides,
});

/** The shop list for a country, with a coffee table, a desk with no price, a monitor out of stock and a low stock lamp. */
export const productListOf = (
  country: 'GB' | 'IE' = 'GB',
  overrides: Partial<ProductListResponse> = {},
): ProductListResponse => ({
  country,
  currency: country === 'GB' ? 'GBP' : 'EUR',
  vatRatePercent: country === 'GB' ? 20 : 23,
  maxQuantityPerLine: 99,
  products: [
    productItem(TABLE, 'Oak Coffee Table'),
    productItem(DESK, 'Dublin Writing Desk', {
      unitPriceMinor: null,
      available: false,
      unavailableReason: 'no_price',
    }),
    productItem(MONITOR, 'Limited Edition Monitor', {
      category: 'electronics',
      stockStatus: 'out_of_stock',
      inStock: 0,
      available: false,
      unavailableReason: 'out_of_stock',
    }),
    productItem(LAMP, 'Last One Floor Lamp', { stockStatus: 'low_stock', inStock: 1 }),
  ],
  ...overrides,
});

/** The quote for the coffee table at this quantity, VAT 20 percent, in whole minor units. */
export const quoteOf = (quantity = 1, overrides: Partial<Quote> = {}): Quote => {
  const net = 12900 * quantity;
  const vat = net * 0.2;
  return {
    currency: 'GBP',
    country: 'GB',
    vatRatePercent: 20,
    coupon: null,
    lines: [
      {
        productId: TABLE,
        name: 'Oak Coffee Table',
        category: 'furniture',
        icon: null,
        unitPriceMinor: 12900,
        quantity,
        subtotalMinor: net,
        discountMinor: 0,
        netMinor: net,
        vatMinor: vat,
        totalMinor: net + vat,
      },
    ],
    subtotalMinor: net,
    discountMinor: 0,
    netMinor: net,
    vatMinor: vat,
    totalMinor: net + vat,
    fingerprint: 'f'.repeat(63) + String(quantity),
    ...overrides,
  };
};
