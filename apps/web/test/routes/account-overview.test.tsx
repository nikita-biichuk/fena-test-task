import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { latestOrder, overviewOf } from '../helpers/account-fixtures';
import { CUSTOMER, mockApi, ok, problem, renderAt } from '../helpers/api';

const ORDER_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const ORDER_B = 'bbbbbbbb-0000-4000-8000-000000000002';
const ORDER_C = 'cccccccc-0000-4000-8000-000000000003';

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

const pending = (id: string, totalMinor: number, expiresAt: string) => ({
  id,
  currency: 'GBP' as const,
  totalMinor,
  expiresAt,
});

describe('the account area', () => {
  it('has a nav of Overview, Orders, Payments, Refunds and Settings, and /account opens Overview', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': ok(overviewOf()) } });
    renderAt('/account');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Hello, Grace Thompson' }),
    ).toBeInTheDocument();
    const nav = within(screen.getByRole('navigation', { name: 'Account' }));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Overview',
      'Orders',
      'Payments',
      'Refunds',
      'Settings',
    ]);
    expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/account/orders');
    expect(nav.getByRole('link', { name: 'Payments' })).toHaveAttribute(
      'href',
      '/account/payments',
    );
    expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/account/settings',
    );
  });

  it('marks the open page in the nav and keeps the nav on every page of the area', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(overviewOf()),
        'GET /payments*': ok({ items: [], nextCursor: null, prevCursor: null }),
      },
    });
    const router = renderAt('/account');
    const nav = within(await screen.findByRole('navigation', { name: 'Account' }));

    fireEvent.click(nav.getByRole('link', { name: 'Payments' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My payments' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/account/payments');
    expect(nav.getByRole('link', { name: 'Payments' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });

  it('on a phone, names the open page on a menu button whose sheet holds the nav', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(overviewOf()),
        'GET /payments*': ok({ items: [], nextCursor: null, prevCursor: null }),
      },
    });
    const router = renderAt('/account');

    fireEvent.click(await screen.findByRole('button', { name: 'Account pages, Overview' }));
    const sheet = await screen.findByRole('dialog', { name: 'Account' });
    fireEvent.click(within(sheet).getByRole('link', { name: 'Payments' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe('/account/payments');
    expect(await screen.findByRole('button', { name: 'Account pages, Payments' })).toBeVisible();
  });

  it('keeps the nav when a path under the area is unknown', async () => {
    mockApi({ user: CUSTOMER });
    renderAt('/account/nope');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Account' })).toBeInTheDocument();
  });
});

describe('Overview', () => {
  it('shows paid orders, the amount spent per currency, open refunds and the latest orders', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(
          overviewOf({
            paidOrdersCount: 3,
            spent: [
              { currency: 'GBP', amountMinor: 12050 },
              { currency: 'EUR', amountMinor: 4000 },
            ],
            openRefundsCount: 1,
            latestOrders: [
              latestOrder(ORDER_A, 'paid', 500),
              latestOrder(ORDER_B, 'refunded', 1999),
              latestOrder(ORDER_C, 'expired', 3000, 'EUR'),
            ],
          }),
        ),
      },
    });
    renderAt('/account');

    const paid = (await screen.findByText('Paid orders')).closest('[data-slot="card"]');
    expect(within(paid as HTMLElement).getByText('3')).toBeInTheDocument();
    const spent = screen.getByText('Spent').closest('[data-slot="card"]') as HTMLElement;
    // Currencies sit side by side, never added together.
    expect(within(spent).getByText('£120.50')).toBeInTheDocument();
    expect(within(spent).getByText('€40.00')).toBeInTheDocument();
    const refunds = screen.getByText('Open refunds').closest('[data-slot="card"]');
    expect(within(refunds as HTMLElement).getByText('1')).toBeInTheDocument();

    const latest = within(screen.getByRole('region', { name: 'Latest orders' }));
    const first = latest.getByRole('link', { name: /Order AAAAAAAA/ });
    expect(first).toHaveAttribute('href', `/orders/${ORDER_A}`);
    expect(first).toHaveTextContent('Paid');
    expect(first).toHaveTextContent('£5.00');
    expect(latest.getByRole('link', { name: /Order BBBBBBBB/ })).toHaveTextContent('Refunded');
    expect(latest.getByRole('link', { name: /Order CCCCCCCC/ })).toHaveTextContent('€30.00');
    expect(latest.getByRole('link', { name: /See all orders/ })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('shows a banner with a countdown and a Pay link for each order waiting for payment', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(
          overviewOf({
            pendingOrders: [
              pending(ORDER_A, 27864, inSeconds(600)),
              pending(ORDER_B, 1999, inSeconds(900)),
            ],
            latestOrders: [latestOrder(ORDER_A, 'pending', 27864)],
          }),
        ),
      },
    });
    renderAt('/account');

    const banner = within(
      await screen.findByRole('region', { name: 'Order AAAAAAAA is waiting for payment' }),
    );
    expect(banner.getByText('£278.64', { exact: false })).toBeInTheDocument();
    expect(banner.getByText(/^(10:00|09:59|09:58)$/)).toBeInTheDocument();
    const pay = banner.getByRole('link', { name: 'Pay for order AAAAAAAA' });
    expect(pay).toHaveAttribute('href', `/orders/${ORDER_A}`);
    // One main button on the screen: the order that expires first.
    expect(pay).toHaveAttribute('data-variant', 'default');
    const second = screen.getByRole('link', { name: 'Pay for order BBBBBBBB' });
    expect(second).toHaveAttribute('data-variant', 'outline');
  });

  it('counts down by the server clock when the browser clock is wrong', async () => {
    // The browser is an hour behind the server: only expiry minus server time (90 s) counts.
    const serverNow = Date.now() + 3_600_000;
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(
          overviewOf({
            serverTime: new Date(serverNow).toISOString(),
            pendingOrders: [pending(ORDER_A, 500, new Date(serverNow + 90_000).toISOString())],
            latestOrders: [latestOrder(ORDER_A, 'pending', 500)],
          }),
        ),
      },
    });
    renderAt('/account');
    expect(await screen.findByText(/^(01:30|01:29)$/)).toBeInTheDocument();
  });

  it('offers no Pay link once the time is up', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': ok(
          overviewOf({
            pendingOrders: [pending(ORDER_A, 500, inSeconds(-5))],
            latestOrders: [latestOrder(ORDER_A, 'pending', 500)],
          }),
        ),
      },
    });
    renderAt('/account');
    expect(await screen.findByText(/This order expires any moment/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Pay for order/ })).not.toBeInTheDocument();
  });

  it('shows an empty state that links to the shop for a customer with no orders', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': ok(overviewOf()) } });
    renderAt('/account');
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
    const shop = screen.getByRole('link', { name: 'Browse products' });
    expect(shop).toHaveAttribute('href', '/');
    expect(shop).toHaveAttribute('data-variant', 'default');
    expect(screen.queryByText('Paid orders')).not.toBeInTheDocument();
  });

  it('shows a skeleton in the shape of its content while it loads', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': { pending: true } } });
    renderAt('/account');
    const loading = await screen.findByLabelText('Loading your overview');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(5);
  });

  it('says it could not load, with a retry that reads it again', async () => {
    let broken = true;
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account/overview': () =>
          broken ? problem(500, 'INTERNAL', 'Broke') : ok(overviewOf({ paidOrdersCount: 2 })),
      },
    });
    renderAt('/account');
    expect(await screen.findByText('We could not load your overview.')).toBeInTheDocument();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Hello,/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
