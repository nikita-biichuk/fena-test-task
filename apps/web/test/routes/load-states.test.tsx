import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, CUSTOMER, mockApi, ok, problem, renderAt } from '../helpers/api';
import { TABLE, productItem, productListOf, putInCart, quoteOf } from '../helpers/shop-fixtures';

const ORDER_ID = '3f2a9c1b-0000-4000-8000-000000000001';
const SHOP = productListOf('GB', {
  maxQuantityPerLine: 10,
  products: [productItem(TABLE, 'Oak Coffee Table')],
});

const QUOTE = quoteOf(2);

// The price summary of a screen with a cart: the shop answers, only the quote waits or fails.
const QUOTE_SCREENS = [
  { path: '/cart', user: null, noun: 'the cart summary' },
  { path: '/checkout', user: CUSTOMER, noun: 'the checkout summary' },
].map((screenOf) => ({
  ...screenOf,
  routes: { 'GET /products?country=GB': ok(SHOP) },
}));

// Every screen that reads data, with the requests it waits on.
const SCREENS = [
  { path: '/', user: null, waits: { 'GET /products*': {} }, noun: 'the shop' },
  {
    path: `/orders/${ORDER_ID}#token=abc`,
    user: null,
    waits: { 'GET /orders/*': {} },
    noun: 'an order',
  },
  { path: '/account', user: CUSTOMER, waits: { 'GET /account/overview': {} }, noun: 'Overview' },
  { path: '/account/settings', user: CUSTOMER, waits: { 'GET /account': {} }, noun: 'Settings' },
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
      // Named for screen readers, and every piece inside is hidden from them.
      const pieces = document.querySelectorAll('[aria-busy="true"] [data-slot="skeleton"]');
      for (const piece of pieces) {
        expect(piece.closest('[aria-hidden="true"]')).not.toBeNull();
        expect(piece.closest('[aria-busy="true"]')).toHaveAttribute('aria-label');
      }
    },
  );
});

describe('the skeleton of a list', () => {
  function region() {
    const busy = document.querySelector('[aria-busy="true"]');
    if (!busy) throw new Error('no loading region');
    return busy as HTMLElement;
  }

  it.each([10, 50])(
    'an admin table shows its real column titles and %i rows, then a pager',
    async (limit) => {
      mockApi({ user: ADMIN, routes: { 'GET /admin/orders*': { pending: true } } });
      renderAt(`/admin/orders?limit=${limit}`);
      await waitFor(() => expect(region()).toBeInTheDocument());
      const titles = [...region().querySelectorAll('thead th')].map((th) => th.textContent);
      expect(titles).toEqual([
        'Order',
        'Customer email',
        'Status',
        'Currency',
        'Total',
        'Items',
        'Created',
      ]);
      expect(region().querySelectorAll('tbody tr')).toHaveLength(limit);
      expect(region().textContent).not.toContain('Showing');
      expect(region().querySelectorAll('.\\@container')).toHaveLength(1);
    },
  );

  it('the refunds queue also stacks its rows into cards for a phone', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/refunds*': { pending: true } } });
    renderAt('/admin/refunds?limit=10');
    await waitFor(() => expect(region()).toBeInTheDocument());
    expect(region().querySelectorAll('.sm\\:hidden > div')).toHaveLength(10);
  });

  it('an account list shows as many rows as its page size, then a pager', async () => {
    mockApi({
      user: CUSTOMER,
      routes: { 'GET /orders*': { pending: true }, 'GET /refunds*': { pending: true } },
    });
    renderAt('/account/orders?limit=10');
    await waitFor(() => expect(region()).toBeInTheDocument());
    expect(region().querySelectorAll('[data-slot="list-row-skeleton"]')).toHaveLength(10);
    expect(region().querySelectorAll('.\\@container')).toHaveLength(1);
  });

  it('the overview shows as many latest orders as it can hold', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': { pending: true } } });
    renderAt('/account');
    await waitFor(() => expect(region()).toBeInTheDocument());
    expect(region().querySelectorAll('[data-slot="list-row-skeleton"]')).toHaveLength(5);
  });
});

describe('while a price summary is worked out', () => {
  it.each(QUOTE_SCREENS)('$noun ($path) shows a skeleton', async (screenOf) => {
    putInCart({ productId: TABLE, quantity: 2 });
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
    putInCart({ productId: TABLE, quantity: 2 });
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
      putInCart({ productId: TABLE, quantity: 2 });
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
    putInCart({ productId: TABLE, quantity: 2 });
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
