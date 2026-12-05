import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, mockApi, renderAt } from './test-api';

const emptyList = { body: { items: [], nextCursor: null, prevCursor: null } };

/** Buttons styled as the one main action: the solid primary and the gradient call to action. */
const primaryButtons = () =>
  [
    ...document.querySelectorAll(
      ':is(button, a)[data-variant="default"], :is(button, a)[data-variant="cta"]',
    ),
  ].map((button) => button.textContent?.trim());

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
});
