import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type {
  AdminCouponDetail,
  AdminCouponRedemptionListResponse,
  AdminOrderDetail,
} from '@fena-test-task/shared';
import { ADMIN, mockApi, ok, problem, renderAt } from '../helpers/api';
import { cancelConfirm, openConfirm } from '../helpers/controls';

const at = '2026-12-04T10:00:00.000Z';
const ORDER_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';

const detailOf = (overrides: Partial<AdminOrderDetail> = {}): AdminOrderDetail => ({
  order: {
    id: ORDER_ID,
    status: 'paid',
    email: 'grace@example.com',
    currency: 'GBP',
    country: 'GB',
    vatRatePercent: 20,
    coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
    lines: [
      {
        productId: 'pr1',
        name: 'Oak Coffee Table',
        category: 'furniture',
        icon: null,
        unitPriceMinor: 12000,
        quantity: 2,
        subtotalMinor: 24000,
        discountMinor: 2400,
        netMinor: 21600,
        vatMinor: 4320,
        totalMinor: 25920,
      },
    ],
    subtotalMinor: 24000,
    discountMinor: 2400,
    netMinor: 21600,
    vatMinor: 4320,
    totalMinor: 25920,
    createdAt: at,
    expiresAt: at,
    serverTime: at,
  },
  customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
  couponId: 'cp1',
  paidAt: at,
  payments: [
    {
      id: 'p1',
      orderId: ORDER_ID,
      customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
      amountMinor: 25920,
      currency: 'GBP',
      outcome: 'failed',
      reason: 'card_declined',
      provider: 'mock',
      providerReference: null,
      createdAt: at,
    },
    {
      id: 'p2',
      orderId: ORDER_ID,
      customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
      amountMinor: 25920,
      currency: 'GBP',
      outcome: 'succeeded',
      reason: null,
      provider: 'mock',
      providerReference: 'mock_ch_42',
      createdAt: at,
    },
  ],
  refund: {
    id: 'r1',
    orderId: ORDER_ID,
    customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
    amountMinor: 25920,
    currency: 'GBP',
    status: 'approved',
    rejectionReason: null,
    simulatedOutcome: null,
    failureReason: null,
    attempts: 0,
    requestedAt: at,
    decidedAt: at,
    updatedAt: at,
  },
  timeline: [
    {
      id: 1,
      occurredAt: at,
      category: 'order',
      action: 'order.created',
      outcome: 'success',
      actor: { type: 'anonymous', id: null, label: 'Visitor' },
      target: { type: 'order', id: ORDER_ID },
      requestId: null,
      metadata: { amountMinor: 25920, currency: 'GBP' },
    },
    {
      id: 2,
      occurredAt: at,
      category: 'payment',
      action: 'payment.attempt_failed',
      outcome: 'failure',
      actor: { type: 'anonymous', id: null, label: 'Visitor' },
      target: { type: 'order', id: ORDER_ID },
      requestId: null,
      metadata: { reason: 'card_declined', attempt: 1 },
    },
    {
      id: 3,
      occurredAt: at,
      category: 'refund',
      action: 'refund.approved',
      outcome: 'success',
      actor: { type: 'admin', id: 'a1', label: 'Seed Admin (seed-admin@example.com)' },
      target: { type: 'order', id: ORDER_ID },
      requestId: null,
      metadata: { refundId: 'r1' },
    },
  ],
  ...overrides,
});

describe('admin order detail', () => {
  it("shows the order's lines, totals, payment attempts, refund and full timeline", async () => {
    mockApi({ user: ADMIN, routes: { [`GET /admin/orders/${ORDER_ID}`]: ok(detailOf()) } });
    renderAt(`/admin/orders/${ORDER_ID}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Order 3F2A9C1B' }),
    ).toBeInTheDocument();
    // Lines and totals, as stored.
    expect(screen.getByText('Oak Coffee Table')).toBeInTheDocument();
    expect(screen.getByText(/2 × £120\.00 excl\. VAT/)).toBeInTheDocument();
    expect(screen.getByText('£259.20', { selector: 'dd' })).toBeInTheDocument();
    expect(screen.getByText('Discount (WELCOME10, 10%)')).toBeInTheDocument();
    expect(screen.getByText('VAT (20%)')).toBeInTheDocument();

    // Payment attempts.
    const payments = screen.getByRole('table', { name: 'Payment attempts' });
    expect(within(payments).getByText('Failed')).toBeInTheDocument();
    expect(within(payments).getByText('Card declined')).toBeInTheDocument();
    expect(within(payments).getByText('Succeeded')).toBeInTheDocument();
    expect(within(payments).getByText('mock_ch_42')).toBeInTheDocument();

    // Refund.
    const refund = screen
      .getByRole('heading', { name: 'Refund' })
      .closest('[data-slot="card"]') as HTMLElement;
    expect(within(refund).getByText('Approved')).toBeInTheDocument();
    expect(within(refund).getByRole('link', { name: 'Open in the refunds queue' })).toHaveAttribute(
      'href',
      `/admin/refunds?orderId=${ORDER_ID}`,
    );

    // Full timeline with who did each step.
    const timeline = screen.getByRole('list', { name: 'Order timeline' });
    const items = within(timeline).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Order placed',
      'Payment attempt failed',
      'Refund approved',
    ]);
    expect(
      within(items[2] as HTMLElement).getByText(/by Seed Admin \(seed-admin@example\.com\)/),
    ).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Failure')).toBeInTheDocument();
  });

  it('opens the details of a timeline step', async () => {
    mockApi({ user: ADMIN, routes: { [`GET /admin/orders/${ORDER_ID}`]: ok(detailOf()) } });
    renderAt(`/admin/orders/${ORDER_ID}`);
    const toggles = await screen.findAllByRole('button', { name: /^Details/ });
    fireEvent.click(toggles[1] as HTMLElement); // the failed attempt
    expect(await screen.findByText('reason')).toBeInTheDocument();
    expect(screen.getByText('card_declined')).toBeInTheDocument();
  });

  it('says so for an order with no payment attempts and no refund', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/orders/${ORDER_ID}`]: ok(
          detailOf({
            payments: [],
            refund: null,
            paidAt: null,
            order: { ...detailOf().order, status: 'pending' },
          }),
        ),
      },
    });
    renderAt(`/admin/orders/${ORDER_ID}`);
    expect(await screen.findByText('No one has tried to pay this order yet.')).toBeInTheDocument();
    expect(screen.getByText('This order cannot be refunded yet.')).toBeInTheDocument();
    expect(screen.getByText('Not paid')).toBeInTheDocument();
  });

  it('shows a clear message for an order that does not exist, with a way back', async () => {
    mockApi({
      user: ADMIN,
      routes: { [`GET /admin/orders/${ORDER_ID}`]: problem(404, 'NOT_FOUND', 'Order not found.') },
    });
    renderAt(`/admin/orders/${ORDER_ID}`);
    expect(await screen.findByRole('heading', { name: 'Order not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All orders' })).toHaveAttribute(
      'href',
      '/admin/orders',
    );
  });
});

const redemptionPage = (
  items: AdminCouponRedemptionListResponse['items'] = [
    {
      id: 'rd1',
      customer: { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com' },
      orderId: ORDER_ID,
      status: 'consumed',
      createdAt: at,
      updatedAt: at,
    },
    {
      id: 'rd2',
      customer: { id: 'c2', name: 'Ada Lovelace', email: 'ada@example.com' },
      orderId: '9d1e0b7c-1111-4222-8333-444455556666',
      status: 'reserved',
      createdAt: at,
      updatedAt: at,
    },
  ],
  extra: Partial<AdminCouponRedemptionListResponse> = {},
): AdminCouponRedemptionListResponse => ({ items, nextCursor: null, prevCursor: null, ...extra });

const couponDetail = (overrides: Partial<AdminCouponDetail> = {}): AdminCouponDetail => ({
  coupon: {
    id: 'cp1',
    code: 'WELCOME10',
    discountPercentage: 10,
    category: null,
    expiresAt: null,
    expired: false,
    maxRedemptions: 5,
    assignedCount: 2,
    redemptions: { reserved: 1, consumed: 2, released: 1 },
    createdAt: at,
  },
  customers: [
    { id: 'c1', name: 'Grace Thompson', email: 'grace@example.com', assignedAt: at },
    { id: 'c2', name: 'Ada Lovelace', email: 'ada@example.com', assignedAt: at },
  ],
  ...overrides,
});

describe('admin coupon detail', () => {
  it('shows the usage, who holds the coupon and every redemption with its order', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(couponDetail()),
      },
    });
    renderAt('/admin/coupons/cp1');
    expect(await screen.findByRole('heading', { level: 1, name: 'WELCOME10' })).toBeInTheDocument();
    expect(screen.getByText('3 of 5 used or held')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Customers who hold it (2)' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Redemptions' });
    expect(within(table).getByText('Used')).toBeInTheDocument();
    expect(within(table).getByText('Held by a pending order')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/admin/orders/${ORDER_ID}`,
    );
  });

  it('offers the first page again when the cursor of the redemptions is refused', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions*': (request) =>
          request.path.includes('cursor=')
            ? problem(400, 'INVALID_CURSOR', 'The cursor is not valid for this list.')
            : ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(couponDetail()),
      },
    });
    const router = renderAt('/admin/coupons/cp1?cursor=stale');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to the first page' }));
    expect(await screen.findByRole('table', { name: 'Redemptions' })).toBeInTheDocument();
    expect(router.state.location.search).not.toContain('cursor=');
  });

  it('does not say nobody used the coupon when the page before the reader emptied, and leads forward', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions*': (request) =>
          request.path.includes('cursor=c8')
            ? ok({ items: [], nextCursor: 'c9', prevCursor: null })
            : ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(couponDetail()),
      },
    });
    renderAt('/admin/coupons/cp1?cursor=c8');
    expect(await screen.findByText(/Nothing is left on this page/)).toBeInTheDocument();
    expect(screen.queryByText('No order has used this coupon yet.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Next page/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the first page' }));
    expect(await screen.findByRole('table', { name: 'Redemptions' })).toBeInTheDocument();
  });

  it('assigns the coupon to the emails typed, in any separator, and refreshes', async () => {
    let detail = couponDetail({ customers: [] });
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': () => ok(detail),
        'POST /admin/coupons/cp1/assign': () => {
          detail = couponDetail();
          return ok(detail);
        },
      },
    });
    renderAt('/admin/coupons/cp1');
    expect(await screen.findByText('Nobody holds this coupon yet.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Customer emails'), {
      target: { value: 'Grace@Example.com,\nada@example.com; grace@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Assign coupon' }));

    expect(await screen.findByText(/These customers can use the coupon now/)).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
      emails: ['grace@example.com', 'ada@example.com'],
    });
    expect(
      await screen.findByRole('heading', { name: 'Customers who hold it (2)' }),
    ).toBeInTheDocument();
  });

  it('names the email the server could not find, and refuses an empty or bad list without asking', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(couponDetail()),
        'POST /admin/coupons/cp1/assign': {
          status: 400,
          body: {
            type: 'urn:fena-test-task:problem:validation-failed',
            title: 'Error',
            status: 400,
            detail: 'The request has invalid fields.',
            code: 'VALIDATION_FAILED',
            errors: [
              { path: 'emails', message: 'No customer has these emails: nobody@example.com.' },
            ],
          },
        },
      },
    });
    renderAt('/admin/coupons/cp1');
    const field = await screen.findByLabelText('Customer emails');
    fireEvent.click(screen.getByRole('button', { name: 'Assign coupon' }));
    expect(await screen.findByText('Enter at least one email.')).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign coupon' }));
    expect(
      await screen.findByText('One of these is not a valid email address.'),
    ).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);

    fireEvent.change(field, { target: { value: 'nobody@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign coupon' }));
    expect(
      await screen.findByText('No customer has these emails: nobody@example.com.'),
    ).toBeInTheDocument();
    expect(field).toBeInvalid();
  });

  it('expires the coupon after a confirmation', async () => {
    let expired = false;
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': () => {
          const detail = couponDetail();
          return ok(
            expired
              ? { ...detail, coupon: { ...detail.coupon, expired: true, expiresAt: at } }
              : detail,
          );
        },
        'POST /admin/coupons/cp1/expire': () => {
          expired = true;
          return ok(couponDetail().coupon);
        },
      },
    });
    renderAt('/admin/coupons/cp1');
    const trigger = await screen.findByRole('button', { name: 'Expire coupon' });
    const ask = () => openConfirm(trigger, 'Expire WELCOME10 now?', 'Keep it active', 'Expire now');
    await cancelConfirm(await ask(), 'Keep it active');
    expect(requests.some((r) => r.path.endsWith('/expire'))).toBe(false);
    const dialog = await ask();
    expect(requests.some((r) => r.path.endsWith('/expire'))).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Expire now' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(
      await screen.findByText('Expired', { selector: '[data-slot="badge"]' }),
    ).toBeInTheDocument();
    // An expired coupon has nothing left to expire.
    expect(screen.queryByRole('button', { name: 'Expire coupon' })).toBeNull();
  });

  it('shows a missing coupon clearly', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': problem(404, 'NOT_FOUND', 'Coupon not found.'),
      },
    });
    renderAt('/admin/coupons/cp1');
    expect(await screen.findByRole('heading', { name: 'Coupon not found' })).toBeInTheDocument();
  });
});

describe('admin order detail links', () => {
  const open = async (overrides: Partial<AdminOrderDetail> = {}) => {
    mockApi({
      user: ADMIN,
      routes: { [`GET /admin/orders/${ORDER_ID}`]: ok(detailOf(overrides)) },
    });
    const router = renderAt(`/admin/orders/${ORDER_ID}`);
    await screen.findByRole('heading', { level: 1, name: 'Order 3F2A9C1B' });
    return router;
  };

  it('links the customer to the customers list on that one customer', async () => {
    await open();
    const facts = screen
      .getByRole('heading', { name: 'Order', level: 2 })
      .closest('[data-slot="card"]') as HTMLElement;
    expect(
      within(facts).getByRole('link', { name: 'Open customer Grace Thompson' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
  });

  it("links the header to the customer's other orders", async () => {
    await open();
    expect(screen.getByRole('link', { name: "Customer's other orders" })).toHaveAttribute(
      'href',
      '/admin/orders?customerId=c1',
    );
  });

  it('links the payment attempts to every payment of this order, and the refund to its queue', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'All payments of this order' })).toHaveAttribute(
      'href',
      `/admin/transactions?orderId=${ORDER_ID}`,
    );
    expect(screen.getByRole('link', { name: 'Open in the refunds queue' })).toHaveAttribute(
      'href',
      `/admin/refunds?orderId=${ORDER_ID}`,
    );
  });

  it('has no payments link when nobody tried to pay', async () => {
    await open({ payments: [] });
    expect(screen.queryByRole('link', { name: 'All payments of this order' })).toBeNull();
  });

  it('links the coupon code to the coupon page, and a product line to the products list on it', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Open coupon WELCOME10' })).toHaveAttribute(
      'href',
      '/admin/coupons/cp1',
    );
    expect(screen.getByRole('link', { name: 'Open product Oak Coffee Table' })).toHaveAttribute(
      'href',
      '/admin/products?id=pr1',
    );
  });

  it('shows a coupon without a link when the order has none to open', async () => {
    await open({ couponId: null });
    expect(screen.queryByRole('link', { name: /Open coupon/ })).toBeNull();
  });

  it('keeps an unknown customer as plain text with no link to a customer', async () => {
    await open({ customer: null });
    expect(screen.getByText('Unknown customer')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open customer/ })).toBeNull();
    expect(screen.queryByRole('link', { name: "Customer's other orders" })).toBeNull();
  });
});

describe('admin coupon detail links', () => {
  it('links the used and held counts to the orders of the coupon, and a zero stays plain text', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(
          couponDetail({
            coupon: {
              ...couponDetail().coupon,
              redemptions: { reserved: 0, consumed: 2, released: 1 },
            },
          }),
        ),
      },
    });
    renderAt('/admin/coupons/cp1');
    await screen.findByRole('heading', { level: 1, name: 'WELCOME10' });
    expect(
      screen.getByRole('link', { name: '2 orders that used coupon WELCOME10' }),
    ).toHaveAttribute('href', '/admin/orders?couponId=cp1');
    expect(screen.queryByRole('link', { name: /pending orders? holding/ })).toBeNull();
    const held = screen.getByText('Held by pending orders').nextElementSibling;
    expect(held).toHaveTextContent('0');
  });

  it('links the held count to the pending orders of the coupon only', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(
          couponDetail({
            coupon: {
              ...couponDetail().coupon,
              redemptions: { reserved: 1, consumed: 2, released: 0 },
            },
          }),
        ),
      },
    });
    renderAt('/admin/coupons/cp1');
    await screen.findByRole('heading', { level: 1, name: 'WELCOME10' });
    expect(
      screen.getByRole('link', { name: '1 pending order holding coupon WELCOME10' }),
    ).toHaveAttribute('href', '/admin/orders?couponId=cp1&status=pending');
  });

  it('links the holders and the redemptions to the customer', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons/cp1/redemptions': ok(redemptionPage()),
        'GET /admin/coupons/cp1': ok(couponDetail()),
      },
    });
    renderAt('/admin/coupons/cp1');
    const holder = await screen.findByRole('link', { name: 'Open customer Ada Lovelace' });
    expect(holder).toHaveAttribute('href', '/admin/customers?id=c2');
    const table = await screen.findByRole('table', { name: 'Redemptions' });
    expect(within(table).getAllByRole('link', { name: /^Open customer / })[0]).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/admin\/customers\?id=/),
    );
  });
});
