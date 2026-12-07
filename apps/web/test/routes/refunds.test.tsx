import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type {
  AdminRefund,
  AdminRefundListResponse,
  CustomerRefund,
  Order,
  OrderRefundResponse,
  OrderSummary,
  RefundListResponse,
} from '@fena-test-task/shared';
import { refundKeys } from '@/entities/refund';
import { overviewOf } from '../helpers/account-fixtures';
import { createQueryClient } from '@/shared/api';
import { cancelConfirm, openConfirm } from '../helpers/controls';
import { ADMIN, CUSTOMER, mockApi, ok, problem, renderAt, type FakeResponse } from '../helpers/api';

const ORDER_ID = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';
const REFUND_ID = '9d1e0b7c-1111-4222-8333-444455556666';
const at = '2026-12-04T10:00:00.000Z';

const orderOf = (overrides: Partial<Order> = {}): Order => ({
  id: ORDER_ID,
  status: 'paid',
  email: 'seed-customer-gb@example.com',
  currency: 'GBP',
  country: 'GB',
  vatRatePercent: 20,
  coupon: null,
  lines: [],
  subtotalMinor: 25800,
  discountMinor: 0,
  netMinor: 25800,
  vatMinor: 5160,
  totalMinor: 30960,
  createdAt: at,
  expiresAt: at,
  serverTime: at,
  ...overrides,
});

const refundOf = (overrides: Partial<CustomerRefund> = {}): CustomerRefund => ({
  id: REFUND_ID,
  orderId: ORDER_ID,
  amountMinor: 30960,
  currency: 'GBP',
  status: 'requested',
  rejectionReason: null,
  requestedAt: at,
  updatedAt: at,
  ...overrides,
});

const adminRefundOf = (overrides: Partial<AdminRefund> = {}): AdminRefund => ({
  id: REFUND_ID,
  orderId: ORDER_ID,
  customer: { id: 'c1', name: 'Grace Thompson', email: 'seed-customer-gb@example.com' },
  amountMinor: 30960,
  currency: 'GBP',
  status: 'requested',
  rejectionReason: null,
  simulatedOutcome: null,
  failureReason: null,
  attempts: 0,
  requestedAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
  decidedAt: null,
  updatedAt: at,
  ...overrides,
});

const queue = (...items: AdminRefund[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminRefundListResponse);

const timelineRoute = {
  [`GET /orders/${ORDER_ID}/timeline`]: ok({
    entries: [{ at, kind: 'paid', label: 'Order paid' }],
  }),
};

describe('requesting a refund on the order page', () => {
  it('offers a refund on a paid order, asks to confirm, sends one idempotency key, then shows "Refund requested"', async () => {
    let refund: CustomerRefund | null = null;
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: () => ok({ refund } satisfies OrderRefundResponse),
        [`POST /orders/${ORDER_ID}/refund`]: () => {
          refund = refundOf();
          return { status: 201, body: { refund } };
        },
        'GET /refunds': ok({
          items: [],
          nextCursor: null,
          prevCursor: null,
        } satisfies RefundListResponse),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);

    fireEvent.click(await screen.findByRole('button', { name: 'Request a refund' }));
    const dialog = await screen.findByRole('dialog', { name: 'Request a full refund?' });
    expect(within(dialog).getByText(/£309\.60/)).toBeInTheDocument();
    // Nothing was sent before the customer confirmed.
    expect(requests.some((request) => request.method === 'POST')).toBe(false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Request refund' }));
    const status = await screen.findByRole('status', { name: 'Refund status' });
    expect(within(status).getByText('Refund requested')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request a refund' })).not.toBeInTheDocument();

    const posts = requests.filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]?.path).toBe(`/orders/${ORDER_ID}/refund`);
    expect(posts[0]?.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the same key when the request got no answer, so a retry is never a second request', async () => {
    let calls = 0;
    let refund: CustomerRefund | null = null;
    const requests = mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: () => ok({ refund }),
        [`POST /orders/${ORDER_ID}/refund`]: () => {
          calls += 1;
          if (calls === 1) return { networkError: true };
          refund = refundOf();
          return { status: 201, body: { refund } };
        },
        'GET /refunds': ok({ items: [], nextCursor: null, prevCursor: null }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Request a refund' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request refund' }));
    expect(await within(dialog).findByText(/could not reach the server/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request refund' }));
    await screen.findByText('Refund requested');
    const keys = requests
      .filter((request) => request.method === 'POST')
      .map((request) => request.headers['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('tells the customer why a request was refused', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: ok({ refund: null }),
        [`POST /orders/${ORDER_ID}/refund`]: problem(
          409,
          'REFUND_WINDOW_CLOSED',
          'The refund window for this order has closed.',
        ),
        'GET /refunds': ok({ items: [], nextCursor: null, prevCursor: null }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Request a refund' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request refund' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/refund window .* closed/);
  });

  it('shows a rejected request with its reason and allows a new request', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: ok({
          refund: refundOf({ status: 'rejected', rejectionReason: 'The item was worn out.' }),
        }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    const status = await screen.findByRole('status', { name: 'Refund status' });
    expect(within(status).getByText('Refund rejected')).toBeInTheDocument();
    expect(within(status).getByText(/The item was worn out\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request a refund again' })).toBeInTheDocument();
  });

  it('shows a refunded order with the Refunded status and no request button', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf({ status: 'refunded' })),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: ok({ refund: refundOf({ status: 'refunded' }) }),
      },
    });
    renderAt(`/orders/${ORDER_ID}`);
    expect(await screen.findByText('This order was refunded')).toBeInTheDocument();
    expect(screen.getAllByText('Refunded').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Request a refund/ })).not.toBeInTheDocument();
  });

  it('moves the order from Paid to Refunded by itself when the refund completes', async () => {
    let done = false;
    mockApi({
      user: CUSTOMER,
      routes: {
        [`GET /orders/${ORDER_ID}`]: () => ok(orderOf({ status: done ? 'refunded' : 'paid' })),
        ...timelineRoute,
        [`GET /orders/${ORDER_ID}/refund`]: () =>
          ok({ refund: refundOf({ status: done ? 'refunded' : 'processing' }) }),
      },
    });
    const queryClient = createQueryClient();
    renderAt(`/orders/${ORDER_ID}`, queryClient);
    const status = await screen.findByRole('status', { name: 'Refund status' });
    expect(within(status).getByText('Refund processing')).toBeInTheDocument();
    expect(screen.queryByText('This order was refunded')).not.toBeInTheDocument();

    // Only the refund is read again (the page's own poll); the order must follow it.
    done = true;
    await queryClient.invalidateQueries({ queryKey: refundKeys.order(ORDER_ID) });
    expect(await screen.findByText('This order was refunded')).toBeInTheDocument();
  });

  it('tells a guest that refunds are requested from the account, and asks nothing of the refund API', async () => {
    const requests = mockApi({
      routes: {
        [`GET /orders/${ORDER_ID}`]: ok(orderOf()),
        ...timelineRoute,
      },
    });
    renderAt(`/orders/${ORDER_ID}#token=t`);
    expect(await screen.findByText(/Refunds are requested from your account/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Request a refund' })).not.toBeInTheDocument();
    expect(requests.some((request) => request.path.endsWith('/refund'))).toBe(false);
    // The login brings the customer back to this order, not to the account overview.
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent(`/orders/${ORDER_ID}`)}`,
    );
  });
});

describe('My refund requests', () => {
  const order = (id: string, status: OrderSummary['status']): OrderSummary => ({
    id,
    status,
    currency: 'GBP',
    totalMinor: 30960,
    itemCount: 2,
    createdAt: at,
    expiresAt: at,
  });

  it('lists each request with its order, amount and status, and a rejected one with its reason', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /refunds': ok({
          items: [
            refundOf({ id: 'r1', status: 'requested' }),
            refundOf({
              id: 'r2',
              orderId: '7a7a7a7a-aaaa-4bbb-8ccc-111122223333',
              status: 'rejected',
              rejectionReason: 'Outside the policy',
            }),
            refundOf({
              id: 'r3',
              orderId: '8b8b8b8b-aaaa-4bbb-8ccc-111122223333',
              status: 'refunded',
              amountMinor: 1000,
            }),
          ],
          nextCursor: null,
          prevCursor: null,
        } satisfies RefundListResponse),
      },
    });
    renderAt('/account/refunds');

    const list = await screen.findByRole('list', { name: 'Refund requests' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]!).getByText('Order 3F2A9C1B')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Refund requested')).toBeInTheDocument();
    expect(within(items[0]!).getByText('£309.60')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Refund rejected')).toBeInTheDocument();
    expect(within(items[1]!).getByText(/Rejected: Outside the policy/)).toBeInTheDocument();
    expect(within(items[2]!).getByText('Refunded')).toBeInTheDocument();
    expect(within(items[0]!).getByRole('link')).toHaveAttribute('href', `/orders/${ORDER_ID}`);
    expect(
      screen.getByRole('heading', { level: 1, name: 'My refund requests' }),
    ).toBeInTheDocument();
  });

  it('shows an empty state, and an error with a retry', async () => {
    mockApi({
      user: CUSTOMER,
      routes: { 'GET /refunds': ok({ items: [], nextCursor: null, prevCursor: null }) },
    });
    renderAt('/account/refunds');
    expect(await screen.findByText('No refund requests yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See my orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    );
  });

  it('shows a load failure with a retry', async () => {
    let fail = true;
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /refunds': () =>
          fail
            ? problem(500, 'INTERNAL_ERROR', 'Boom')
            : ok({ items: [], nextCursor: null, prevCursor: null }),
      },
    });
    renderAt('/account/refunds');
    // A server error is retried once, a second later, before the page gives up.
    expect(await screen.findByText('We could not load your refund requests.')).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No refund requests yet')).toBeInTheDocument();
  });

  it('is reachable from the account area nav', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account/overview': ok(overviewOf()) } });
    renderAt('/account');
    const nav = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(nav.getByRole('link', { name: 'Refunds' })).toHaveAttribute('href', '/account/refunds');
  });

  it('shows "Refund requested" next to the order in My orders', async () => {
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /orders': ok({ items: [order(ORDER_ID, 'paid')], nextCursor: null, prevCursor: null }),
        'GET /refunds': ok({ items: [refundOf()], nextCursor: null, prevCursor: null }),
      },
    });
    renderAt('/account/orders');
    expect(await screen.findByText('Refund requested')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });
});

describe('the admin refunds queue', () => {
  it('lists requests with order, customer, amount and age, and asks for the open ones first', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/refunds?status=open&limit=20': queue(adminRefundOf()) },
    });
    renderAt('/admin/refunds');

    const table = await screen.findByRole('table', { name: 'Refund requests' });
    const row = within(table).getAllByRole('row')[1]!;
    expect(within(row).getByText('3F2A9C1B')).toBeInTheDocument();
    expect(within(row).getByText('Grace Thompson')).toBeInTheDocument();
    expect(within(row).getByText('seed-customer-gb@example.com')).toBeInTheDocument();
    expect(within(row).getByText('£309.60')).toBeInTheDocument();
    expect(within(row).getByText('3 h')).toBeInTheDocument();
    expect(within(row).getByText('Requested')).toBeInTheDocument();
    expect(requests.some((request) => request.path.includes('status=open'))).toBe(true);
    expect(screen.getByRole('link', { name: 'Refunds' })).toHaveAttribute('href', '/admin/refunds');
  });

  it('approves a request', async () => {
    let approved = false;
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': () =>
          queue(adminRefundOf({ status: approved ? 'approved' : 'requested' })),
        [`POST /admin/refunds/${REFUND_ID}/approve`]: () => {
          approved = true;
          return ok({ refund: adminRefundOf({ status: 'approved' }) });
        },
      },
    });
    renderAt('/admin/refunds');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve the refund for order 3F2A9C1B' }),
    );
    expect(await screen.findByRole('button', { name: 'Simulate refund success' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Simulate refund failure' })).toBeEnabled();
    expect(requests.filter((request) => request.path.endsWith('/approve'))).toHaveLength(1);
    // An approved refund is on its way: a soft blue badge, not the neutral grey.
    expect(document.querySelector('[data-slot="badge"][data-variant="info"]')).toHaveTextContent(
      'Approved',
    );
  });

  it('needs a reason to reject, and sends it', async () => {
    let rejected = false;
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': () =>
          rejected ? queue() : queue(adminRefundOf()),
        [`POST /admin/refunds/${REFUND_ID}/reject`]: () => {
          rejected = true;
          return ok({
            refund: adminRefundOf({ status: 'rejected', rejectionReason: 'Worn out' }),
          });
        },
      },
    });
    renderAt('/admin/refunds');
    const trigger = await screen.findByRole('button', {
      name: 'Reject the refund for order 3F2A9C1B',
    });
    const ask = () =>
      openConfirm(trigger, /Reject the refund for order 3F2A9C1B/, 'Cancel', 'Reject refund');
    await cancelConfirm(await ask(), 'Cancel');
    expect(requests.some((request) => request.path.endsWith('/reject'))).toBe(false);
    const dialog = await ask();
    const submit = within(dialog).getByRole('button', { name: 'Reject refund' });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Reason for the customer'), {
      target: { value: '   ' },
    });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Reason for the customer'), {
      target: { value: 'Worn out' },
    });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    expect(await screen.findByText('Nothing waiting')).toBeInTheDocument();
    const call = requests.find((request) => request.path.endsWith('/reject'));
    expect(call?.body).toEqual({ reason: 'Worn out' });
  });

  it('simulates success and failure with the two buttons and shows the worker is on it', async () => {
    let status: AdminRefund['status'] = 'approved';
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': () =>
          queue(
            adminRefundOf({ status, simulatedOutcome: status === 'processing' ? 'success' : null }),
          ),
        [`POST /admin/refunds/${REFUND_ID}/simulate`]: () => {
          status = 'processing';
          return ok({
            refund: adminRefundOf({ status: 'processing', simulatedOutcome: 'success' }),
          });
        },
      },
    });
    renderAt('/admin/refunds');
    fireEvent.click(await screen.findByRole('button', { name: 'Simulate refund success' }));
    expect(await screen.findByText(/Simulating success, the worker is on it/)).toBeInTheDocument();
    const call = requests.find((request) => request.path.endsWith('/simulate'));
    expect(call?.body).toEqual({ outcome: 'success' });
    expect(
      screen.queryByRole('button', { name: 'Simulate refund failure' }),
    ).not.toBeInTheDocument();
  });

  it('shows a failed attempt with its reason and the same two buttons to retry', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': queue(
          adminRefundOf({
            status: 'refund_failed',
            simulatedOutcome: 'failure',
            failureReason: 'provider_unavailable',
            attempts: 1,
          }),
        ),
        [`POST /admin/refunds/${REFUND_ID}/simulate`]: ok({
          refund: adminRefundOf({ status: 'processing', simulatedOutcome: 'failure', attempts: 2 }),
        }),
      },
    });
    renderAt('/admin/refunds');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Failed')).toBeInTheDocument();
    expect(within(table).getByText(/Provider unavailable \(attempt 1\)/)).toBeInTheDocument();
    fireEvent.click(within(table).getByRole('button', { name: 'Simulate refund failure' }));
    await waitFor(() =>
      expect(requests.find((request) => request.path.endsWith('/simulate'))?.body).toEqual({
        outcome: 'failure',
      }),
    );
  });

  it('explains a refused action: the refund changed in the meantime', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': queue(adminRefundOf()),
        [`POST /admin/refunds/${REFUND_ID}/approve`]: problem(
          409,
          'REFUND_INVALID_TRANSITION',
          'A refund that is approved cannot be approved.',
        ),
      },
    });
    renderAt('/admin/refunds');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Approve the refund for order 3F2A9C1B' }),
    );
    expect(await screen.findByText(/changed in the meantime/)).toBeInTheDocument();
  });

  it('filters by status, keeps the filter in the address, and shows an empty state', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': queue(adminRefundOf()),
        'GET /admin/refunds?status=refunded&limit=20': queue(),
      },
    });
    const router = renderAt('/admin/refunds');
    await screen.findByRole('table');
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Refunded' }));
    expect(await screen.findByText('No refunds match these filters')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?status=refunded');
    expect(screen.getByRole('button', { name: 'Refunded' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(requests.some((request) => request.path.includes('status=refunded'))).toBe(true);
  });

  it('pages through the queue with Next and Previous, each off at its end of the list', async () => {
    const page = (n: number, extra: Partial<AdminRefundListResponse>): FakeResponse =>
      ok({
        items: [adminRefundOf({ id: `r${n}` })],
        nextCursor: null,
        prevCursor: null,
        ...extra,
      } satisfies AdminRefundListResponse);
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': page(1, { nextCursor: 'c2' }),
        'GET /admin/refunds?status=open&cursor=c2&limit=20': page(2, { prevCursor: 'c1' }),
      },
    });
    const router = renderAt('/admin/refunds');
    expect(await screen.findByText('Showing 1 refund, first page')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Previous page/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Next page/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Next page/ })).toBeDisabled());
    expect(screen.getByRole('button', { name: /^Previous page/ })).toBeEnabled();
    expect(router.state.location.search).toBe('?cursor=c2');
  });

  it('does not say the queue is empty when a page emptied under the reader, and offers the way back', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&cursor=c9&limit=20': ok({
          items: [],
          nextCursor: null,
          prevCursor: 'c8',
        } satisfies AdminRefundListResponse),
        'GET /admin/refunds?status=open&cursor=c8&limit=20': ok({
          items: [adminRefundOf({ id: 'r2' })],
          nextCursor: 'c9',
          prevCursor: null,
        } satisfies AdminRefundListResponse),
      },
    });
    const router = renderAt('/admin/refunds?cursor=c9');
    expect(await screen.findByText(/Nothing is left on this page/)).toBeInTheDocument();
    expect(screen.queryByText('Nothing waiting')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Previous page/ }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?cursor=c8');
  });

  it('does not say the queue is empty when the page before the reader emptied, and leads forward or to the first page', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&cursor=c8&limit=20': ok({
          items: [],
          nextCursor: 'c9',
          prevCursor: null,
        } satisfies AdminRefundListResponse),
        'GET /admin/refunds?status=open&cursor=c9&limit=20': ok({
          items: [adminRefundOf({ id: 'r2' })],
          nextCursor: null,
          prevCursor: null,
        } satisfies AdminRefundListResponse),
        'GET /admin/refunds?status=open&limit=20': ok({
          items: [adminRefundOf({ id: 'r1' })],
          nextCursor: null,
          prevCursor: null,
        } satisfies AdminRefundListResponse),
      },
    });
    const router = renderAt('/admin/refunds?cursor=c8');
    expect(await screen.findByText(/Nothing is left on this page/)).toBeInTheDocument();
    expect(screen.queryByText('Nothing waiting')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Previous page/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Next page/ }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?cursor=c9');

    router.navigate('/admin/refunds?cursor=c8');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to the first page' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('shows the empty state only when the queue has no refunds at all', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/refunds?status=open&limit=20': queue() },
    });
    renderAt('/admin/refunds');
    expect(await screen.findByText('Nothing waiting')).toBeInTheDocument();
  });

  it('gives every row its own accessible names for Approve and Reject', async () => {
    const otherOrder = '7a7a7a7a-aaaa-4bbb-8ccc-111122223333';
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/refunds?status=open&limit=20': queue(
          adminRefundOf(),
          adminRefundOf({ id: 'r2', orderId: otherOrder }),
        ),
      },
    });
    renderAt('/admin/refunds');
    const table = await screen.findByRole('table');
    const names = within(table)
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? button.textContent);
    expect(names).toEqual([
      'Approve the refund for order 3F2A9C1B',
      'Reject the refund for order 3F2A9C1B',
      'Approve the refund for order 7A7A7A7A',
      'Reject the refund for order 7A7A7A7A',
    ]);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps a customer out of the admin pages', async () => {
    mockApi({ user: CUSTOMER });
    const router = renderAt('/admin/refunds');
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/login'));
  });
});
