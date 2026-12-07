import { describe, expect, it } from 'vitest';
import { EMAIL_TEMPLATE_DEFINITIONS, type Order } from '@fena-test-task/shared';
import { confirmationEmailVariables } from './confirmation-email';

const ORIGIN = 'https://shop.example.com';

const order: Order = {
  id: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
  status: 'paid',
  email: 'ada@example.com',
  currency: 'GBP',
  country: 'GB',
  vatRatePercent: 20,
  coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
  lines: [
    {
      productId: 'p1',
      name: 'Oak Coffee Table',
      category: 'furniture',
      icon: null,
      unitPriceMinor: 10000,
      quantity: 2,
      subtotalMinor: 20000,
      discountMinor: 2000,
      netMinor: 18000,
      vatMinor: 3600,
      totalMinor: 21600,
    },
    {
      productId: 'p2',
      name: 'Desk Lamp',
      category: null,
      icon: null,
      unitPriceMinor: 1005,
      quantity: 1,
      subtotalMinor: 1005,
      discountMinor: 0,
      netMinor: 1005,
      vatMinor: 201,
      totalMinor: 1206,
    },
  ],
  subtotalMinor: 21005,
  discountMinor: 2000,
  netMinor: 19005,
  vatMinor: 3801,
  totalMinor: 22806,
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: '2026-12-04T10:10:00.000Z',
  serverTime: '2026-12-04T10:01:00.000Z',
};

describe('confirmationEmailVariables', () => {
  it('carries lines, quantities, discount, VAT, total and currency from the stored snapshots', () => {
    const variables = confirmationEmailVariables(order, 'Ada Buyer', ORIGIN);
    expect(variables).toMatchObject({
      name: 'Ada Buyer',
      orderId: '3F2A9C1B',
      currency: 'GBP',
      subtotal: '£210.05',
      discount: '£20.00 (coupon WELCOME10)',
      vat: '£38.01',
      vatRatePercent: '20',
      deliveryCountry: 'United Kingdom',
      total: '£228.06',
      orderUrl: 'https://shop.example.com/orders/3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
    });
    expect(variables['lines']).toBe(
      '2 x Oak Coffee Table: £216.00 incl. VAT\n1 x Desk Lamp: £12.06 incl. VAT',
    );
  });

  it('shows a plain zero discount when there is no coupon', () => {
    expect(
      confirmationEmailVariables({ ...order, coupon: null, discountMinor: 0 }, 'Ada', ORIGIN)[
        'discount'
      ],
    ).toBe('£0.00');
  });

  it('fits the variables the order_confirmation template declares', () => {
    const declared = EMAIL_TEMPLATE_DEFINITIONS.order_confirmation.variables.map((v) => v.name);
    expect(Object.keys(confirmationEmailVariables(order, 'Ada', ORIGIN)).sort()).toEqual(
      declared.sort(),
    );
  });
});
