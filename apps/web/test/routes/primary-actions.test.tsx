import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { latestOrder, overviewOf, profileRoute } from '../helpers/account-fixtures';
import { ADMIN, CUSTOMER, mockApi, ok, renderAt } from '../helpers/api';
import { TABLE, quoteOf } from '../helpers/shop-fixtures';

const emptyList = { body: { items: [], nextCursor: null, prevCursor: null } };

/**
 * Buttons styled as the one main action: the solid primary and a solid destructive outside a
 * dialog (inside its own dialog it is that dialog's main button).
 */
const primaryButtons = () =>
  [
    ...document.querySelectorAll(
      ':is(button, a)[data-variant="default"], :is(button, a)[data-variant="destructive"]',
    ),
  ]
    .filter(
      (button) =>
        button.getAttribute('data-variant') !== 'destructive' ||
        button.closest('[role="dialog"], [role="alertdialog"]') === null,
    )
    .map((button) => button.textContent?.trim());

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

const couponPageRoutes = {
  'GET /admin/coupons/cp1/redemptions*': emptyList,
  'GET /admin/coupons/cp1': { body: couponDetail },
  'GET /admin/customers?*': emptyList,
};

describe('one primary action on a screen', () => {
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

  it('the coupon page has Assign coupon, and Expire coupon is red tinted, not a second solid button', async () => {
    mockApi({ user: ADMIN, routes: couponPageRoutes });
    renderAt('/admin/coupons/cp1');
    const expire = await screen.findByRole('button', { name: 'Expire coupon' });
    expect(expire).toHaveAttribute('data-variant', 'destructive-soft');
    expect(primaryButtons()).toEqual(['Assign coupon']);
  });

  it('the destructive button of a dialog is not counted against the screen', async () => {
    mockApi({ user: ADMIN, routes: couponPageRoutes });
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
        'POST /orders/quote': { body: quoteOf(1) },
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

  it('Settings has Save changes, and Delete account is outlined', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account': profileRoute() } });
    renderAt('/account/settings');
    await screen.findByLabelText('Name');
    expect(primaryButtons()).toEqual(['Save changes']);
  });

  it('Overview has the Pay link of the order that expires first', async () => {
    const pending = (id: string, seconds: number) => ({
      id,
      number: id.slice(0, 8).toUpperCase(),
      currency: 'GBP' as const,
      totalMinor: 500,
      expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
    });
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(
          overviewOf({
            pendingOrders: [
              pending('aaaaaaaa-0000-4000-8000-000000000001', 300),
              pending('bbbbbbbb-0000-4000-8000-000000000002', 600),
            ],
            latestOrders: [latestOrder('aaaaaaaa-0000-4000-8000-000000000001', 'pending', 500)],
          }),
        ),
      },
    });
    renderAt('/account');
    await screen.findByRole('link', { name: 'Pay for order BBBBBBBB' });
    expect(primaryButtons()).toEqual(['Pay']);
  });

  it('Overview of a customer with no orders has Browse products', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': ok(overviewOf()) } });
    renderAt('/account');
    await screen.findByText('No orders yet');
    expect(primaryButtons()).toEqual(['Browse products']);
  });
});
