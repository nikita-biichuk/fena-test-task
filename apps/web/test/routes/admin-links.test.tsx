import { QueryClient } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type {
  AdminAuditEntry,
  AdminPaymentAttempt,
  AdminRefund,
  DashboardResponse,
} from '@fena-test-task/shared';
import { TOO_MANY_REQUESTS_MESSAGE } from '@/shared/api';
import { localDay } from '@/shared/lib/time';
import { ADMIN, EMPTY_DASHBOARD, mockApi, ok, problem, renderAt } from '../helpers/api';
import { auditRow, couponRow, customerRow, orderRow, productRow } from '../helpers/admin-rows';
import { emailPage, failedEmail } from '../helpers/fixtures';

const at = '2026-12-04T10:00:00.000Z';
const ORDER_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';
const MISSING_ID = '9d8c7b6a-0000-4000-8000-000000000000';

const noRetryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

const page = <T,>(items: T[]) => ok({ items, nextCursor: null, prevCursor: null });

const attemptRow = (): AdminPaymentAttempt => ({
  id: 'p1',
  orderId: ORDER_ID,
  customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
  amountMinor: 30960,
  currency: 'GBP',
  outcome: 'succeeded',
  reason: null,
  provider: 'mock',
  providerReference: 'mock_ch_1',
  createdAt: at,
});

const refundRow = (): AdminRefund => ({
  id: 'r1',
  orderId: ORDER_ID,
  customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
  amountMinor: 30960,
  currency: 'GBP',
  status: 'requested',
  rejectionReason: null,
  simulatedOutcome: null,
  failureReason: null,
  attempts: 0,
  requestedAt: at,
  decidedAt: null,
  updatedAt: at,
});

const queryOf = (requests: { path: string }[], prefix: string) => {
  const found = [...requests].reverse().find((request) => request.path.startsWith(prefix));
  return Object.fromEntries(new URLSearchParams(found?.path.split('?')[1] ?? ''));
};

describe('active ID filters as chips', () => {
  const customerRoute = { 'GET /admin/customers/c1': ok({ customer: customerRow() }) };

  it('names the customer, sends the filter, and removing it keeps the others and returns to page one', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { ...customerRoute, 'GET /admin/orders?*': page([orderRow()]) },
    });
    const router = renderAt('/admin/orders?customerId=c1&status=paid&cursor=abc');

    expect(await screen.findByText('Customer: Grace Thompson (grace@example.com)')).toBeVisible();
    expect(queryOf(requests, '/admin/orders?')).toMatchObject({
      customerId: 'c1',
      status: 'paid',
      cursor: 'abc',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove customer filter' }));
    await waitFor(() => expect(router.state.location.search).toBe('?status=paid'));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Active filters' })).toBeNull());
    const after = queryOf(requests, '/admin/orders?');
    expect(after).toMatchObject({ status: 'paid' });
    expect(after).not.toHaveProperty('customerId');
    expect(after).not.toHaveProperty('cursor');
  });

  it('keeps the filter in the URL, so Back brings the chip back', async () => {
    mockApi({
      user: ADMIN,
      routes: { ...customerRoute, 'GET /admin/orders?*': page([orderRow()]) },
    });
    const router = renderAt('/admin/orders?customerId=c1');
    fireEvent.click(await screen.findByRole('button', { name: 'Remove customer filter' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await router.navigate(-1);
    // The router state moves before the screen does, so wait on what the person sees.
    await waitFor(() => expect(screen.getByText(/^Customer: Grace Thompson/)).toBeVisible());
    expect(router.state.location.search).toBe('?customerId=c1');
  });

  it('says "not found" for a well formed ID that does not exist, with the same remove button and an empty list', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/customers/${MISSING_ID}`]: problem(404, 'NOT_FOUND', 'Customer not found.'),
        'GET /admin/orders?*': page([]),
      },
    });
    renderAt(`/admin/orders?customerId=${MISSING_ID}`);
    expect(await screen.findByText('Customer: not found')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove customer filter' })).toBeVisible();
    expect(await screen.findByText('No orders match these filters')).toBeVisible();
  });

  it('ends a malformed ID on "not found" and the empty state, with no retry, as the server refuses it', async () => {
    const refused = problem(400, 'VALIDATION_FAILED', 'Validation failed.');
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers/gone': refused,
        'GET /admin/orders?*': {
          status: 400,
          body: { ...refused.body, errors: [{ path: 'customerId', message: 'Invalid GUID' }] },
        },
      },
    });
    renderAt('/admin/orders?customerId=gone');
    expect(await screen.findByText('Customer: not found')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove customer filter' })).toBeVisible();
    expect(await screen.findByText('No orders match these filters')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByText('We could not load the orders.')).toBeNull();
  });

  it.each([
    ['a server error', problem(500, 'INTERNAL_ERROR', 'Boom.'), undefined],
    ['a 429', problem(429, 'RATE_LIMITED', 'Slow down.'), TOO_MANY_REQUESTS_MESSAGE],
  ])(
    'says the name could not be loaded after %s, and the chip stays removable',
    async (_, answer, title) => {
      mockApi({
        user: ADMIN,
        routes: { 'GET /admin/customers/c1': answer, 'GET /admin/orders?*': page([orderRow()]) },
      });
      renderAt('/admin/orders?customerId=c1', noRetryClient());
      const chip = await screen.findByText('Customer: could not be loaded');
      expect(chip).toHaveAttribute('title', title ?? 'Customer: could not be loaded');
      expect(screen.getByRole('button', { name: 'Remove customer filter' })).toBeVisible();
    },
  );

  it('names an order, a coupon and a product by what people know them as', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1': ok({ coupon: couponRow(), customers: [] }),
        'GET /admin/products/pr1': ok({ product: productRow() }),
        'GET /admin/orders?*': page([orderRow()]),
      },
    });
    renderAt(`/admin/orders?couponId=cp1&productId=pr1`);
    expect(await screen.findByText('Coupon: WELCOME10')).toBeVisible();
    expect(screen.getByText('Product: Oak Coffee Table')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove coupon filter' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove product filter' })).toBeVisible();
  });

  it('names an order by its number on the transactions list', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': page([orderRow()]),
        'GET /admin/transactions?*': page([attemptRow()]),
      },
    });
    renderAt(`/admin/transactions?orderId=${ORDER_ID}`);
    expect(await screen.findByText('Order: 3F2A9C1B')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove order filter' })).toBeVisible();
  });

  it('shows the order filter of the refunds queue and lists every status of that order', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/orders?*': page([]), 'GET /admin/refunds?*': page([refundRow()]) },
    });
    renderAt(`/admin/refunds?orderId=${ORDER_ID}`);
    expect(await screen.findByText('Order: not found')).toBeVisible();
    const query = queryOf(requests, '/admin/refunds?');
    expect(query).toMatchObject({ orderId: ORDER_ID });
    expect(query).not.toHaveProperty('status');
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the open queue one click away on a refunds list narrowed to a customer', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers/c1': ok({ customer: customerRow() }),
        'GET /admin/refunds?*': page([refundRow()]),
      },
    });
    const router = renderAt('/admin/refunds?customerId=c1');
    await screen.findByRole('table', { name: 'Refund requests' });
    expect(queryOf(requests, '/admin/refunds?')).not.toHaveProperty('status');

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() =>
      expect(queryOf(requests, '/admin/refunds?')).toMatchObject({ status: 'open' }),
    );
    expect(router.state.location.search).toBe('?customerId=c1&status=open');
  });

  it('names the customer behind a "View history" link and a customer actor link on the audit log', async () => {
    mockApi({
      user: ADMIN,
      routes: { ...customerRoute, 'GET /admin/audit?*': page([auditRow()]) },
    });
    const router = renderAt('/admin/audit?targetType=customer&targetId=c1');
    expect(
      await screen.findByText('Target customer: Grace Thompson (grace@example.com)'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Remove target filter' }));
    await waitFor(() => expect(router.state.location.search).toBe('?targetType=customer'));
    cleanup();

    renderAt('/admin/audit?actorType=customer&actorId=c1');
    expect(await screen.findByText('Actor: Grace Thompson (grace@example.com)')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Remove actor filter' })).toBeVisible();
  });

  it('names an order, coupon or product target, and leaves an admin actor and other targets as text', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1': ok({ coupon: couponRow(), customers: [] }),
        'GET /admin/audit?*': page([auditRow()]),
      },
    });
    renderAt('/admin/audit?targetType=coupon&targetId=cp1&actorType=admin&actorId=a1');
    expect(await screen.findByText('Target coupon: WELCOME10')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Remove actor filter' })).toBeNull();
    cleanup();

    renderAt('/admin/audit?targetType=setting&targetId=refundWindowDays');
    await screen.findByRole('table', { name: 'Audit log' });
    expect(screen.queryByRole('list', { name: 'Active filters' })).toBeNull();
  });

  it('shows a customer chip on the customers list and the products list', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        ...customerRoute,
        'GET /admin/customers?*': page([customerRow()]),
        'GET /admin/products/pr1': ok({ product: productRow() }),
        'GET /admin/products?*': page([productRow()]),
      },
    });
    renderAt('/admin/customers?id=c1');
    expect(await screen.findByText(/^Customer: Grace Thompson/)).toBeVisible();
    cleanup();
    renderAt('/admin/products?id=pr1');
    expect(await screen.findByText('Product: Oak Coffee Table')).toBeVisible();
  });
});

describe('chip names after an edit', () => {
  it('shows the renamed customer in the chip once the edit is saved', async () => {
    let customer = customerRow();
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers/c1': () => ok({ customer }),
        'GET /admin/customers?*': () => page([customer]),
        'PATCH /admin/customers/c1': () => {
          customer = customerRow({ name: 'Grace Hopper' });
          return ok({ customer });
        },
      },
    });
    renderAt('/admin/customers?id=c1');
    expect(await screen.findByText('Customer: Grace Thompson (grace@example.com)')).toBeVisible();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Grace Thompson' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Grace Thompson' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Grace Hopper' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save customer' }));

    expect(await screen.findByText('Customer: Grace Hopper (grace@example.com)')).toBeVisible();
    expect(screen.queryByText(/Customer: Grace Thompson/)).toBeNull();
  });

  it('shows the renamed product in the chip once the edit is saved', async () => {
    let product = productRow();
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products/pr1': () => ok({ product }),
        'GET /admin/products?*': () => page([product]),
        'PATCH /admin/products/pr1': () => {
          product = productRow({ name: 'Oak Table' });
          return ok({ product });
        },
      },
    });
    renderAt('/admin/products?id=pr1');
    expect(await screen.findByText('Product: Oak Coffee Table')).toBeVisible();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Oak Coffee Table' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Oak Coffee Table' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Oak Table' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));

    expect(await screen.findByText('Product: Oak Table')).toBeVisible();
  });
});

describe('links in the customers table', () => {
  it('links the counts to the orders list, with names that say where they go, and a zero is text', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/customers?*': page([customerRow({ completedOrdersCount: 12 })]) },
    });
    renderAt('/admin/customers');
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect(
      within(table).getByRole('link', { name: '12 completed orders of Grace Thompson' }),
    ).toHaveAttribute('href', '/admin/orders?customerId=c1&status=completed');
    expect(within(table).queryByRole('link', { name: /abandoned orders/ })).toBeNull();
  });

  it('links a non zero abandoned count to the expired orders of the customer', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': page([customerRow({ abandonedOrdersCount: 1 })]),
      },
    });
    renderAt('/admin/customers');
    expect(
      await screen.findByRole('link', { name: '1 abandoned order of Grace Thompson' }),
    ).toHaveAttribute('href', '/admin/orders?customerId=c1&status=expired');
  });

  it('keeps the row actions and adds the views in a More menu of real links', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/customers?*': page([customerRow()]) } });
    renderAt('/admin/customers');
    expect(await screen.findByRole('button', { name: 'Edit Grace Thompson' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Suspend Grace Thompson' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete Grace Thompson' })).toBeVisible();

    fireEvent.keyDown(screen.getByRole('button', { name: 'More actions for Grace Thompson' }), {
      key: 'Enter',
    });
    const hrefs = {
      'View orders': '/admin/orders?customerId=c1',
      'View payments': '/admin/transactions?customerId=c1',
      'View refunds': '/admin/refunds?customerId=c1',
      'View history': '/admin/audit?targetType=customer&targetId=c1',
    };
    for (const [name, href] of Object.entries(hrefs)) {
      expect(await screen.findByRole('menuitem', { name })).toHaveAttribute('href', href);
    }
  });

  it('keeps the views for a deleted customer, whose records stay', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': page([
          customerRow({ name: 'Deleted customer', status: 'deleted' }),
        ]),
      },
    });
    renderAt('/admin/customers');
    expect(await screen.findByText('Read only')).toBeVisible();
    expect(screen.getByRole('button', { name: 'More actions for Deleted customer' })).toBeVisible();
  });
});

describe('links in the orders, transactions and refunds tables', () => {
  it('links the customer of an order to the customers list on that customer', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': page([orderRow()]) } });
    renderAt('/admin/orders');
    const table = await screen.findByRole('table', { name: 'Orders' });
    expect(
      within(table).getByRole('link', { name: 'Open customer grace@example.com' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
    expect(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/admin/orders/${ORDER_ID}`,
    );
  });

  it('links the order and the customer of a payment attempt', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/transactions?*': page([attemptRow()]) } });
    renderAt('/admin/transactions');
    const table = await screen.findByRole('table', { name: 'Payment attempts' });
    expect(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/admin/orders/${ORDER_ID}`,
    );
    expect(
      within(table).getByRole('link', { name: 'Open customer grace@example.com' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
  });

  it('shows an unknown customer of a payment attempt as text', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/transactions?*': page([{ ...attemptRow(), customer: null }]) },
    });
    renderAt('/admin/transactions');
    const table = await screen.findByRole('table', { name: 'Payment attempts' });
    expect(within(table).getByText('Unknown customer')).toBeVisible();
    expect(within(table).queryByRole('link', { name: /Open customer/ })).toBeNull();
  });

  it('links the order and the customer of a refund in the queue', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/refunds?*': page([refundRow()]) } });
    renderAt('/admin/refunds');
    const table = await screen.findByRole('table', { name: 'Refund requests' });
    expect(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/admin/orders/${ORDER_ID}`,
    );
    expect(
      within(table).getByRole('link', { name: 'Open customer Grace Thompson' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
  });
});

describe('links in the coupons and products tables', () => {
  it('links the used count to the orders of the coupon, and a zero is text', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons?*': page([
          couponRow(),
          couponRow({
            id: 'cp2',
            code: 'UNUSED5',
            redemptions: { reserved: 0, consumed: 0, released: 0 },
          }),
        ]),
      },
    });
    renderAt('/admin/coupons');
    const table = await screen.findByRole('table', { name: 'Coupons' });
    expect(
      within(table).getByRole('link', { name: '3 orders that used or hold coupon WELCOME10' }),
    ).toHaveAttribute('href', '/admin/orders?couponId=cp1');
    expect(within(table).getByRole('link', { name: 'Open coupon UNUSED5' })).toBeVisible();
    expect(
      within(table).queryByRole('link', { name: /orders? that used or hold coupon UNUSED5/ }),
    ).toBeNull();
  });

  it('puts "View orders" for a product in its More menu', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/products?*': page([productRow()]) } });
    renderAt('/admin/products');
    fireEvent.keyDown(
      await screen.findByRole('button', { name: 'More actions for Oak Coffee Table' }),
      { key: 'Enter' },
    );
    expect(await screen.findByRole('menuitem', { name: 'View orders' })).toHaveAttribute(
      'href',
      '/admin/orders?productId=pr1',
    );
  });
});

describe('links in the audit log and the failed emails', () => {
  const targets: [AdminAuditEntry['target'], string, string][] = [
    [{ type: 'order', id: ORDER_ID }, 'Open order 3F2A9C1B', `/admin/orders/${ORDER_ID}`],
    [
      { type: 'coupon', id: 'cp1-aaaa-bbbb-cccc' },
      'Open coupon cp1-aaaa-bbbb-cccc',
      '/admin/coupons/cp1-aaaa-bbbb-cccc',
    ],
    [{ type: 'customer', id: 'c1' }, 'Open customer c1', '/admin/customers?id=c1'],
    [{ type: 'product', id: 'pr1' }, 'Open product pr1', '/admin/products?id=pr1'],
    [{ type: 'refund', id: 'r1' }, 'Open refund r1', '/admin/refunds?status=all'],
  ];

  it.each(targets)('links a %j target to its page', async (target, name, href) => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/audit?*': page([auditRow({ target })]) },
    });
    renderAt('/admin/audit');
    expect(await screen.findByRole('link', { name })).toHaveAttribute('href', href);
  });

  it('leaves a target with no page of its own as text', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/audit?*': page([auditRow()]) } });
    renderAt('/admin/audit');
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(within(table).getByText('refundWindowDays')).toBeVisible();
    expect(within(table).queryByRole('link', { name: /Open setting/ })).toBeNull();
  });

  it('links an admin or customer actor to the log of everything they did, and not a system actor', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/audit?*': page([
          auditRow({ actor: { type: 'admin', id: 'a1', label: 'Seed Admin' } }),
          auditRow({
            id: 2,
            actor: { type: 'customer', id: 'c1', label: 'Grace Thompson' },
          }),
          auditRow({ id: 3, actor: { type: 'system', id: null, label: null } }),
        ]),
      },
    });
    renderAt('/admin/audit');
    expect(await screen.findByRole('link', { name: 'Audit log of Seed Admin' })).toHaveAttribute(
      'href',
      '/admin/audit?actorType=admin&actorId=a1',
    );
    expect(screen.getByRole('link', { name: 'Audit log of Grace Thompson' })).toHaveAttribute(
      'href',
      '/admin/audit?actorType=customer&actorId=c1',
    );
    expect(screen.getAllByRole('link', { name: /^Audit log of / })).toHaveLength(2);
  });

  it('links the recipient of a failed email to its customer, and an unknown address stays text', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': emailPage([
          failedEmail({ id: 'e1', to: 'grace@example.com', customerId: 'c1' }),
          failedEmail({ id: 'e2', to: 'guest@example.com', customerId: null }),
        ]),
      },
    });
    renderAt('/admin/emails');
    const table = await screen.findByRole('table', { name: 'Failed emails' });
    expect(
      within(table).getByRole('link', { name: 'Open customer grace@example.com' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
    expect(within(table).getByText('guest@example.com')).toBeVisible();
    expect(within(table).queryByRole('link', { name: /guest@example.com/ })).toBeNull();
  });
});

describe('links on the dashboard', () => {
  const dashboard: DashboardResponse = {
    ...EMPTY_DASHBOARD,
    ordersByStatus: { pending: 1, paid: 5, expired: 0, refunded: 2 },
    conversion: { paid: 5, expired: 2, rate: 5 / 7 },
    refundRate: { refunded: 2, paid: 7, rate: 2 / 7 },
    failedEmails: 3,
  };

  it('links each count to the list with its status and the dashboard range, and a zero is text', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboard) } });
    renderAt('/admin');
    const from = localDay(Date.now() - 7 * 86_400_000);
    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    expect(
      within(rates).getByRole('link', {
        name: '5 orders with status Paid in the last 7 days',
      }),
    ).toHaveAttribute('href', `/admin/orders?status=paid&from=${from}`);
    expect(
      within(rates).getByRole('link', {
        name: '1 order with status Awaiting payment in the last 7 days',
      }),
    ).toHaveAttribute('href', `/admin/orders?status=pending&from=${from}`);
    expect(within(rates).queryByRole('link', { name: /with status Expired/ })).toBeNull();
  });

  it('links the conversion count, which includes refunded orders, to the completed orders', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboard) } });
    renderAt('/admin');
    const from = localDay(Date.now() - 7 * 86_400_000);
    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    expect(
      within(rates).getByRole('link', { name: '5 completed orders in the last 7 days' }),
    ).toHaveAttribute('href', `/admin/orders?status=completed&from=${from}`);
  });

  it('links the refunded count to the refunds queue and the failed emails to the failed emails list', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?range=7d': ok(dashboard) } });
    renderAt('/admin');
    const rates = await screen.findByRole('region', { name: 'Orders and rates' });
    expect(
      within(rates).getByRole('link', {
        name: '2 completed refunds, list them in the refunds queue',
      }),
    ).toHaveAttribute('href', '/admin/refunds?status=refunded');
    expect(
      within(rates).getByRole('link', { name: '3 failed emails, open the list' }),
    ).toHaveAttribute('href', '/admin/emails');
  });

  it('sends no start day for all time', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/dashboard?range=all': ok({ ...dashboard, range: 'all' }) },
    });
    renderAt('/admin?range=all');
    expect(
      await screen.findByRole('link', { name: '5 orders with status Paid since the shop opened' }),
    ).toHaveAttribute('href', '/admin/orders?status=paid');
  });
});
