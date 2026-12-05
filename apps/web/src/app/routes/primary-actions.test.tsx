import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, mockApi, renderAt } from './test-api';

const emptyList = { body: { items: [], nextCursor: null, prevCursor: null } };

const TABLE = '5f0f3a52-0000-4000-8000-000000000001';

/**
 * Buttons styled as the one main action: the solid primary, the gradient call to action, and a
 * solid destructive outside a dialog (inside its own dialog it is that dialog's main button).
 */
const primaryButtons = () =>
  [
    ...document.querySelectorAll(
      ':is(button, a)[data-variant="default"], :is(button, a)[data-variant="cta"], :is(button, a)[data-variant="destructive"]',
    ),
  ]
    .filter(
      (button) =>
        button.getAttribute('data-variant') !== 'destructive' ||
        button.closest('[role="dialog"]') === null,
    )
    .map((button) => button.textContent?.trim());

const quote = {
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
      quantity: 1,
      subtotalMinor: 12900,
      discountMinor: 0,
      netMinor: 12900,
      vatMinor: 2580,
      totalMinor: 15480,
    },
  ],
  subtotalMinor: 12900,
  discountMinor: 0,
  netMinor: 12900,
  vatMinor: 2580,
  totalMinor: 15480,
  fingerprint: 'f',
};

const couponDetail = {
  coupon: {
    id: 'cp1',
    code: 'WELCOME10',
    discountPercentage: 10,
    category: null,
    expiresAt: null,
    expired: false,
    maxRedemptions: 5,
    assignedCount: 0,
    redemptions: { reserved: 0, consumed: 0, released: 0 },
    createdAt: '2026-12-04T10:00:00.000Z',
  },
  customers: [],
};

describe('one primary action on a screen (AC-9)', () => {
  it('the login has one: the link request', async () => {
    mockApi();
    renderAt('/login');
    await screen.findByRole('heading', { level: 1, name: 'Log in' });
    expect(primaryButtons()).toEqual(['Email me a login link']);
  });

  it('the staff sign in has one, and it is not the customer one', async () => {
    mockApi();
    renderAt('/admin/login');
    await screen.findByRole('heading', { level: 1, name: 'Admin login' });
    expect(primaryButtons()).toEqual(['Email me a login link']);
  });

  it('the orders list has Search as its one', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': emptyList } });
    renderAt('/admin/orders');
    await screen.findByRole('heading', { level: 1, name: 'Orders' });
    expect(primaryButtons()).toEqual(['Search']);
  });

  it('a list with a create action has that one, and Search is secondary', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': emptyList } });
    renderAt('/admin/products');
    await screen.findByRole('heading', { level: 1, name: 'Products' });
    expect(primaryButtons()).toEqual(['New product']);
  });

  it('the refunds queue has none, since its actions sit in table rows', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/refunds?*': emptyList } });
    renderAt('/admin/refunds');
    await screen.findByRole('heading', { level: 1, name: 'Refunds' });
    expect(primaryButtons()).toEqual([]);
  });

  it('the coupon page has Assign coupon, and Expire coupon is outlined, not a second solid button', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions*': emptyList,
        'GET /admin/coupons/cp1': { body: couponDetail },
        'GET /admin/customers?*': emptyList,
      },
    });
    renderAt('/admin/coupons/cp1');
    const expire = await screen.findByRole('button', { name: 'Expire coupon' });
    expect(expire).toHaveAttribute('data-variant', 'outline');
    expect(primaryButtons()).toEqual(['Assign coupon']);
  });

  it('the destructive button of a dialog is not counted against the screen', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions*': emptyList,
        'GET /admin/coupons/cp1': { body: couponDetail },
        'GET /admin/customers?*': emptyList,
      },
    });
    renderAt('/admin/coupons/cp1');
    fireEvent.click(await screen.findByRole('button', { name: 'Expire coupon' }));
    const confirm = await screen.findByRole('button', { name: 'Expire now' });
    expect(confirm).toHaveAttribute('data-variant', 'destructive');
    expect(primaryButtons()).toEqual(['Assign coupon']);
  });

  it('the checkout email step has Continue, then Place order once the email is found', async () => {
    localStorage.setItem(
      'fena-test-task.cart.v1',
      JSON.stringify([{ productId: TABLE, quantity: 1 }]),
    );
    mockApi({
      routes: {
        'POST /checkout/customer': { body: { orderCurrency: 'GBP', deliveryCountry: 'GB' } },
        'POST /orders/quote': { body: quote },
      },
    });
    renderAt('/checkout');
    fireEvent.change(await screen.findByLabelText('Email address'), {
      target: { value: 'seed-customer-gb@example.com' },
    });
    expect(primaryButtons()).toEqual(['Continue']);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Ordering for', { exact: false });
    expect(primaryButtons()).toEqual(['Place order']);
  });
});
