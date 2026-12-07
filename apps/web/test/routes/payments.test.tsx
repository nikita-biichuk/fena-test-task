import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_SUSPENDED_MESSAGE } from '@fena-test-task/shared';
import type {
  Order,
  OrderTimelineResponse,
  PayOrderResponse,
  PaymentListResponse,
  Quote,
  ReorderResponse,
} from '@fena-test-task/shared';
import {
  CUSTOMER,
  expectSupportLink,
  mockApi,
  ok,
  problem,
  type FakeResponse,
  renderAt,
} from '../helpers/api';

const ORDER_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';
const TABLE = '5f0f3a52-0000-4000-8000-000000000001';

const orderOf = (overrides: Partial<Order> = {}): Order => ({
  id: ORDER_ID,
  status: 'pending',
  email: 'seed-customer-gb@example.com',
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
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  serverTime: new Date().toISOString(),
  ...overrides,
});

const timeline = (...kinds: OrderTimelineResponse['entries']): FakeResponse =>
  ok({ entries: kinds } satisfies OrderTimelineResponse);
const at = '2026-12-04T10:00:00.000Z';

describe('paying on the order page', () => {
  it('shows both simulation buttons while the order is pending, and Pay (success) sends one idempotency key', async () => {
    let paid = false;
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: () => ok(orderOf({ status: paid ? 'paid' : 'pending' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
        [`POST /orders/${ORDER_ID}/pay`]: () => {
          paid = true;
          return ok({
            outcome: 'succeeded',
            reason: null,
            order: orderOf({ status: 'paid' }),
          } satisfies PayOrderResponse);
        },
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=tok_secret`);

    const success = await screen.findByRole('button', { name: 'Pay (success)' });
    expect(screen.getByRole('button', { name: 'Pay (fail)' })).toBeEnabled();
    fireEvent.click(success);

    expect(await screen.findByText('Payment received')).toBeInTheDocument();
    const pay = requests.filter((request) => request.path === `/orders/${ORDER_ID}/pay`);
    expect(pay).toHaveLength(1);
    expect(pay[0]?.method).toBe('POST');
    expect(pay[0]?.body).toEqual({ simulate: 'success' });
    expect(pay[0]?.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(pay[0]?.headers['x-order-token']).toBe('tok_secret');
    // The pay buttons are gone once the order is paid, and the badge says Paid.
    expect(screen.queryByRole('button', { name: 'Pay (success)' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Paid').length).toBeGreaterThan(0);
  });

  it('shows why a failed attempt failed, keeps the order payable, and lets the customer pay again', async () => {
    const answers: PayOrderResponse[] = [
      { outcome: 'failed', reason: 'insufficient_funds', order: orderOf() },
      { outcome: 'succeeded', reason: null, order: orderOf({ status: 'paid' }) },
    ];
    let status: Order['status'] = 'pending';
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: () => ok(orderOf({ status })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
        [`POST /orders/${ORDER_ID}/pay`]: () => {
          const answer = answers.shift();
          if (answer?.outcome === 'succeeded') status = 'paid';
          return ok(answer);
        },
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);

    fireEvent.click(await screen.findByRole('button', { name: 'Pay (fail)' }));
    expect(await screen.findByText('Payment failed: Insufficient funds')).toBeInTheDocument();
    expect(screen.getByText(/still open/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay (success)' })).toBeEnabled();
    expect(screen.getByRole('timer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pay (success)' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pay (success)' })).toBeNull());
    // The failure toast does not stay beside the page that says the order is paid.
    await waitFor(() =>
      expect(screen.queryByText('Payment failed: Insufficient funds')).not.toBeInTheDocument(),
    );
    const keys = requests
      .filter((request) => request.path === `/orders/${ORDER_ID}/pay`)
      .map((request) => request.headers['idempotency-key']);
    // Two separate attempts: two separate keys.
    expect(new Set(keys).size).toBe(2);
  });

  it('keeps the same key when a request got no answer, so a retry is never a second payment', async () => {
    let calls = 0;
    let status: Order['status'] = 'pending';
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: () => ok(orderOf({ status })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
        [`POST /orders/${ORDER_ID}/pay`]: () => {
          calls += 1;
          if (calls === 1) return { networkError: true };
          status = 'paid';
          return ok({ outcome: 'succeeded', reason: null, order: orderOf({ status: 'paid' }) });
        },
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);

    fireEvent.click(await screen.findByRole('button', { name: 'Pay (success)' }));
    expect(await screen.findByText(/could not reach the server/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pay (success)' }));
    await screen.findByText('Payment received');
    const keys = requests
      .filter((request) => request.path === `/orders/${ORDER_ID}/pay`)
      .map((request) => request.headers['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('says so when the order expired before the payment went through', async () => {
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
        [`POST /orders/${ORDER_ID}/pay`]: problem(409, 'ORDER_EXPIRED', 'This order expired.'),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    fireEvent.click(await screen.findByRole('button', { name: 'Pay (success)' }));
    expect(await screen.findByText(/expired before the payment went through/)).toBeInTheDocument();
  });

  it('says the neutral text when the account is suspended', async () => {
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
        [`POST /orders/${ORDER_ID}/pay`]: problem(403, 'ACCOUNT_SUSPENDED', 'Suspended.'),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    fireEvent.click(await screen.findByRole('button', { name: 'Pay (success)' }));
    expect(await screen.findByText(ACCOUNT_SUSPENDED_MESSAGE)).toBeInTheDocument();
    await expectSupportLink(screen.getByRole('region', { name: /Notifications/ }));
  });

  it('disables paying when the countdown is at zero and shows the order as expired once the server says so', async () => {
    const serverNow = Date.now();
    let status: Order['status'] = 'pending';
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: () =>
          ok(
            orderOf({
              status,
              serverTime: new Date(serverNow).toISOString(),
              expiresAt: new Date(serverNow - 1000).toISOString(),
            }),
          ),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);

    expect(await screen.findByText('The time to pay is up')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pay (success)' })).not.toBeInTheDocument();
    status = 'expired';
    // The page keeps reading a late order every second, so the change arrives without a reload.
    expect(await screen.findByText('This order expired')).toBeInTheDocument();
    expect(screen.getAllByText('Expired').length).toBeGreaterThan(0);
  });
});

describe('after a guest pays', () => {
  it('offers "Log in to track your orders", which sends a login link to the order email', async () => {
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'paid' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({ at, kind: 'paid', label: 'Order paid' }),
        'POST /auth/customer/login-link': { status: 202, body: { status: 'accepted' } },
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);

    fireEvent.click(await screen.findByRole('button', { name: 'Log in to track your orders' }));
    expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
    const sent = requests.find((request) => request.path === '/auth/customer/login-link');
    expect(sent?.body).toEqual({
      email: 'seed-customer-gb@example.com',
      next: '/account/orders',
    });
  });

  it('does not offer it to someone who is already logged in', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'paid' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({ at, kind: 'paid', label: 'Order paid' }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    await screen.findByText('Payment received');
    expect(
      screen.queryByRole('button', { name: 'Log in to track your orders' }),
    ).not.toBeInTheDocument();
  });
});

describe('the order timeline', () => {
  it('lists each entry with its label, the failure reason of an attempt and the time', async () => {
    mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'paid' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline(
          { at, kind: 'created', label: 'Order placed' },
          {
            at,
            kind: 'payment_attempt',
            label: 'Payment attempt 1 failed',
            outcome: 'failed',
            reason: 'card_declined',
          },
          {
            at,
            kind: 'payment_attempt',
            label: 'Payment attempt 2 succeeded',
            outcome: 'succeeded',
          },
          { at, kind: 'paid', label: 'Order paid' },
          { at, kind: 'confirmation_email_sent', label: 'Confirmation email sent' },
        ),
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);

    const list = await screen.findByRole('list', { name: 'Order timeline' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Order placed',
      'Payment attempt 1 failed',
      'Payment attempt 2 succeeded',
      'Order paid',
      'Confirmation email sent',
    ]);
    expect(within(items[1]!).getByText('Card declined')).toBeInTheDocument();
  });
});

describe('reorder', () => {
  const plan: ReorderResponse = {
    items: [{ productId: TABLE, quantity: 1 }],
    email: 'seed-customer-gb@example.com',
    couponCode: 'WELCOME10',
    changes: [
      { kind: 'removed', productId: 'p2', name: 'Last One Floor Lamp', reason: 'out_of_stock' },
      { kind: 'reduced', productId: TABLE, name: 'Oak Coffee Table', from: 2, to: 1 },
    ],
  };
  const quote: Quote = {
    currency: 'GBP',
    country: 'GB',
    vatRatePercent: 20,
    coupon: { code: 'WELCOME10', discountPercentage: 10, category: null },
    lines: [],
    subtotalMinor: 0,
    discountMinor: 0,
    netMinor: 0,
    vatMinor: 0,
    totalMinor: 0,
    fingerprint: 'f'.repeat(64),
  };

  it('refills the cart and opens checkout with a note of what changed', async () => {
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'expired' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'expired',
          label: 'Order expired',
        }),
        [`POST /orders/${ORDER_ID}/reorder`]: ok(plan),
        'POST /orders/quote': ok(quote),
      },
    });
    const router = renderAt(`/orders/${ORDER_ID}`);

    fireEvent.click(await screen.findByRole('button', { name: 'Reorder these items' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));

    expect(JSON.parse(localStorage.getItem('fena-test-task.cart.v1') ?? '[]')).toEqual(plan.items);
    expect(
      await screen.findByText('We refilled your cart from your earlier order'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Last One Floor Lamp was left out because it is out of stock.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Oak Coffee Table: only 1 can be bought now (you had 2).'),
    ).toBeInTheDocument();
    expect(screen.getByText('Coupon WELCOME10 is applied again.')).toBeInTheDocument();
    // Checkout quotes the refilled cart fresh, with the coupon.
    await waitFor(() => {
      const quoted = requests.find((request) => request.path === '/orders/quote');
      expect(quoted?.body).toMatchObject({ items: plan.items, couponCode: 'WELCOME10' });
    });
    // Nothing is placed by a reorder.
    expect(
      requests.some((request) => request.method === 'POST' && request.path === '/orders'),
    ).toBe(false);
  });

  it("sends the private token with the reorder and pre fills a guest's email at checkout", async () => {
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'expired' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'expired',
          label: 'Order expired',
        }),
        [`POST /orders/${ORDER_ID}/reorder`]: ok({ ...plan, couponCode: null, changes: [] }),
      },
    });
    const router = renderAt(`/orders/${ORDER_ID}#token=tok_guest`);
    fireEvent.click(await screen.findByRole('button', { name: 'Reorder these items' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));

    const reorder = requests.find((request) => request.path === `/orders/${ORDER_ID}/reorder`);
    expect(reorder?.headers['x-order-token']).toBe('tok_guest');
    expect(await screen.findByLabelText('Email address')).toHaveValue(
      'seed-customer-gb@example.com',
    );
  });

  it('leaves the cart alone and says so when nothing can be bought any more', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'expired' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'expired',
          label: 'Order expired',
        }),
        [`POST /orders/${ORDER_ID}/reorder`]: ok({ ...plan, items: [], couponCode: null }),
      },
    });
    const router = renderAt(`/orders/${ORDER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Reorder these items' }));
    expect(await screen.findByText(/None of the items from this order/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`);
    expect(localStorage.getItem('fena-test-task.cart.v1')).toBeNull();
  });

  it.each(['paid', 'refunded'] as const)(
    'offers "Buy these items again" on a %s order, and nothing on one waiting for payment',
    async (status) => {
      mockApi({
        user: CUSTOMER,
        routes: {
          [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status })),
          [`GET /orders/${ORDER_ID}/timeline`]: timeline({ at, kind: 'paid', label: 'Order paid' }),
          [`GET /orders/${ORDER_ID}/refund`]: ok({ refund: null }),
          [`POST /orders/${ORDER_ID}/reorder`]: ok(plan),
        },
      });
      const router = renderAt(`/orders/${ORDER_ID}`);
      fireEvent.click(await screen.findByRole('button', { name: 'Buy these items again' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    },
  );

  it('does not offer a reorder while the order still waits for payment', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'pending' })),
        [`GET /orders/${ORDER_ID}/timeline`]: timeline({
          at,
          kind: 'created',
          label: 'Order placed',
        }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    await screen.findByRole('timer');
    expect(screen.queryByRole('button', { name: /Reorder|Buy these items again/ })).toBeNull();
  });
});

describe('My payments', () => {
  const list = (
    items: PaymentListResponse['items'],
    extra: Partial<PaymentListResponse> = {},
  ): PaymentListResponse => ({
    items,
    nextCursor: null,
    prevCursor: null,
    ...extra,
  });

  it('lists attempts newest first with order, amount, outcome, time and the failure reason', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /payments': ok(
          list([
            {
              id: 'a2',
              orderId: 'bbbbbbbb-0000-4000-8000-000000000002',
              amountMinor: 30960,
              currency: 'GBP',
              outcome: 'succeeded',
              reason: null,
              createdAt: '2026-12-04T10:05:00.000Z',
            },
            {
              id: 'a1',
              orderId: ORDER_ID,
              amountMinor: 1999,
              currency: 'GBP',
              outcome: 'failed',
              reason: 'card_declined',
              createdAt: '2026-12-04T10:01:00.000Z',
            },
          ]),
        ),
      },
    });
    renderAt('/account/payments');

    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Order BBBBBBBB')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Succeeded')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('£309.60')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Failed')).toBeInTheDocument();
    expect(within(rows[1]!).getByText(/Card declined/)).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link')).toHaveAttribute('href', `/orders/${ORDER_ID}`);
  });

  it('shows an empty state, and a visitor is sent to log in', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /payments': ok(list([])) } });
    renderAt('/account/payments');
    expect(await screen.findByText('No payments yet')).toBeInTheDocument();
  });

  it('does not say there are no payments when the page before the reader emptied, and leads back', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /payments?cursor=c2': ok(list([], { nextCursor: 'c3' })),
        'GET /payments?cursor=c3': ok(
          list([
            {
              id: 'a1',
              orderId: ORDER_ID,
              amountMinor: 1999,
              currency: 'GBP',
              outcome: 'failed',
              reason: 'card_declined',
              createdAt: '2026-12-04T10:01:00.000Z',
            },
          ]),
        ),
      },
    });
    const router = renderAt('/account/payments?cursor=c2');
    expect(await screen.findByText(/Nothing is left on this page/)).toBeInTheDocument();
    expect(screen.queryByText('No payments yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Next page/ }));
    expect(await screen.findByText('Failed')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?cursor=c3');
  });

  it('offers the first page from an empty page with a cursor', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /payments?cursor=c2': ok(list([], { prevCursor: 'c1' })),
        'GET /payments': ok(list([])),
      },
    });
    const router = renderAt('/account/payments?cursor=c2');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to the first page' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(await screen.findByText('No payments yet')).toBeInTheDocument();
  });

  it('is behind the customer login', async () => {
    mockApi();
    const router = renderAt('/account/payments');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain('next=%2Faccount%2Fpayments');
  });
});
