import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, CUSTOMER, mockApi, ok, problem, renderAt } from '../helpers/api';

const ORDER_ID = '3f2a9c1b-0000-4000-8000-000000000001';
const TABLE = '5f0f3a52-0000-4000-8000-000000000001';

const SHOP = {
  country: 'GB',
  currency: 'GBP',
  vatRatePercent: 20,
  maxQuantityPerLine: 10,
  products: [
    {
      id: TABLE,
      name: 'Oak Coffee Table',
      shortDescription: 'A table.',
      category: 'furniture',
      icon: null,
      stockStatus: 'in_stock',
      inStock: 25,
      allowSellingWhenOutOfStock: false,
      unitPriceMinor: 15480,
      available: true,
      unavailableReason: null,
    },
  ],
};

const QUOTE = {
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
      quantity: 2,
      subtotalMinor: 25800,
      discountMinor: 0,
      netMinor: 25800,
      vatMinor: 5160,
      totalMinor: 30960,
    },
  ],
  subtotalMinor: 25800,
  discountMinor: 0,
  netMinor: 25800,
  vatMinor: 5160,
  totalMinor: 30960,
  fingerprint: 'f'.repeat(64),
};

// The price summary of a screen with a cart: the shop answers, only the quote waits or fails.
const QUOTE_SCREENS = [
  { path: '/cart', user: null, noun: 'the cart summary' },
  { path: '/checkout', user: CUSTOMER, noun: 'the checkout summary' },
].map((screenOf) => ({
  ...screenOf,
  routes: { 'GET /products?country=GB': ok(SHOP) },
}));

const putInCart = () =>
  localStorage.setItem(
    'fena-test-task.cart.v1',
    JSON.stringify([{ productId: TABLE, quantity: 2 }]),
  );

// Every screen that reads data, with the requests it waits on.
const SCREENS = [
  { path: '/', user: null, waits: { 'GET /products*': {} }, noun: 'the shop' },
  {
    path: `/orders/${ORDER_ID}#token=abc`,
    user: null,
    waits: { 'GET /orders/*': {} },
    noun: 'an order',
  },
  {
    path: '/account/orders',
    user: CUSTOMER,
    waits: { 'GET /orders*': {}, 'GET /refunds*': {} },
    noun: 'My orders',
  },
  {
    path: '/account/payments',
    user: CUSTOMER,
    waits: { 'GET /payments*': {} },
    noun: 'My payments',
  },
  { path: '/account/refunds', user: CUSTOMER, waits: { 'GET /refunds*': {} }, noun: 'My refunds' },
  ...[
    ['/admin', 'the dashboard'],
    ['/admin/orders', 'the orders list'],
    [`/admin/orders/${ORDER_ID}`, 'an order'],
    ['/admin/transactions', 'the transactions list'],
    ['/admin/refunds', 'the refunds queue'],
    ['/admin/customers', 'the customers list'],
    ['/admin/products', 'the products list'],
    ['/admin/coupons', 'the coupons list'],
    [`/admin/coupons/${ORDER_ID}`, 'a coupon'],
    ['/admin/emails', 'the failed emails list'],
    ['/admin/audit', 'the audit log'],
    ['/admin/settings', 'the settings'],
    ['/admin/templates', 'the templates'],
  ].map(([path, noun]) => ({
    path: path as string,
    user: ADMIN,
    waits: { 'GET /admin/*': {} },
    noun: noun as string,
  })),
];

describe('while data loads', () => {
  it.each(SCREENS)(
    '$noun ($path) shows a skeleton in the shape of its content',
    async (screenOf) => {
      mockApi({
        user: screenOf.user,
        routes: Object.fromEntries(
          Object.keys(screenOf.waits).map((key) => [key, { pending: true }]),
        ),
      });
      renderAt(screenOf.path);
      await waitFor(() =>
        expect(
          document.querySelector('[aria-busy="true"] [data-slot="skeleton"]'),
        ).toBeInTheDocument(),
      );
    },
  );
});

describe('while a price summary is worked out', () => {
  it.each(QUOTE_SCREENS)('$noun ($path) shows a skeleton', async (screenOf) => {
    putInCart();
    mockApi({
      user: screenOf.user,
      routes: { ...screenOf.routes, 'POST /orders/quote': { pending: true } },
    });
    renderAt(screenOf.path);
    expect(await screen.findByLabelText('Working out your prices')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('when a price summary fails', () => {
  it.each(QUOTE_SCREENS)('$noun ($path) says so, never an endless skeleton', async (screenOf) => {
    putInCart();
    mockApi({
      user: screenOf.user,
      routes: { ...screenOf.routes, 'POST /orders/quote': problem(500, 'INTERNAL', 'Broke') },
    });
    renderAt(screenOf.path);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('This did not load');
    expect(screen.queryByLabelText('Working out your prices')).not.toBeInTheDocument();
  });

  it.each(QUOTE_SCREENS)(
    '$noun ($path) prices again when Try again is pressed',
    async (screenOf) => {
      putInCart();
      let broken = true;
      mockApi({
        user: screenOf.user,
        routes: {
          ...screenOf.routes,
          'POST /orders/quote': () => (broken ? problem(500, 'INTERNAL', 'Broke') : ok(QUOTE)),
        },
      });
      renderAt(screenOf.path);
      const retry = await screen.findByRole('button', { name: 'Try again' });
      broken = false;
      fireEvent.click(retry);
      expect(await screen.findAllByText('£51.60')).not.toHaveLength(0);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('shows the message of a refused quote on the cart, with Try again', async () => {
    putInCart();
    mockApi({
      routes: {
        'GET /products?country=GB': ok(SHOP),
        'POST /orders/quote': problem(409, 'OUT_OF_STOCK', 'Oak Coffee Table ran out.'),
      },
    });
    renderAt('/cart');
    expect(await screen.findByRole('alert')).toHaveTextContent('Oak Coffee Table ran out.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to checkout' })).toBeDisabled();
  });
});

describe('when data fails to load', () => {
  it.each(SCREENS.filter((screenOf) => screenOf.path !== '/'))(
    '$noun ($path) says so and offers Try again',
    async (screenOf) => {
      mockApi({
        user: screenOf.user,
        routes: Object.fromEntries(
          Object.keys(screenOf.waits).map((key) => [key, problem(500, 'INTERNAL', 'Broke')]),
        ),
      });
      renderAt(screenOf.path);
      expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
      expect(screen.getAllByRole('alert')[0]).toHaveTextContent('This did not load');
    },
  );

  it('loads the shop again when Try again is pressed', async () => {
    let broken = true;
    mockApi({
      routes: {
        'GET /products*': () =>
          broken
            ? problem(500, 'INTERNAL', 'Broke')
            : ok({
                country: 'GB',
                currency: 'GBP',
                vatRatePercent: 20,
                maxQuantityPerLine: 10,
                products: [],
              }),
      },
    });
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load the products.');
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/no products on sale/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says an order that does not exist is not found, with no retry', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/orders/*': problem(404, 'NOT_FOUND', 'No such order') },
    });
    renderAt(`/admin/orders/${ORDER_ID}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Order not found');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
