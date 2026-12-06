import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '@/shared/api';
import { chooseOption, pickDate, todayIso } from '../helpers/controls';
import type {
  AdminAuditEntry,
  AdminAuditListResponse,
  AdminCoupon,
  AdminCouponListResponse,
  AdminCustomer,
  AdminCustomerListResponse,
  AdminOrderListItem,
  AdminOrderListResponse,
  AdminPaymentAttempt,
  AdminProduct,
  AdminProductListResponse,
  AdminTransactionListResponse,
} from '@fena-test-task/shared';
import {
  ADMIN,
  mockApi,
  ok,
  problem,
  type FakeResponse,
  type RecordedRequest,
  renderAt,
} from '../helpers/api';

const at = '2026-12-04T10:00:00.000Z';

/** The query string of the last request that matches a prefix, as a plain object. */
const lastQuery = (requests: RecordedRequest[], prefix: string): Record<string, string> => {
  const found = [...requests].reverse().find((request) => request.path.startsWith(prefix));
  return Object.fromEntries(new URLSearchParams(found?.path.split('?')[1] ?? ''));
};

const orderRow = (overrides: Partial<AdminOrderListItem> = {}): AdminOrderListItem => ({
  id: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
  customerId: 'c1',
  customerEmail: 'grace@example.com',
  status: 'paid',
  currency: 'GBP',
  totalMinor: 30960,
  itemCount: 2,
  createdAt: at,
  paidAt: at,
  ...overrides,
});
const orderPage = (
  items: AdminOrderListItem[],
  extra: Partial<AdminOrderListResponse> = {},
): FakeResponse =>
  ok({
    items,
    nextCursor: null,
    prevCursor: null,
    ...extra,
  } satisfies AdminOrderListResponse);

describe('admin orders list', () => {
  it('lists orders, with the order number linking to its detail', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': orderPage([
          orderRow(),
          orderRow({
            id: '9d1e0b7c-1111-4222-8333-444455556666',
            status: 'expired',
            currency: 'EUR',
            totalMinor: 5000,
          }),
        ]),
      },
    });
    const router = renderAt('/admin/orders');

    const table = await screen.findByRole('table', { name: 'Orders' });
    expect(
      within(table).getAllByRole('link', { name: 'Open customer grace@example.com' }),
    ).toHaveLength(2);
    expect(within(table).getByText('£309.60')).toBeInTheDocument();
    expect(within(table).getByText('€50.00')).toBeInTheDocument();
    expect(within(table).getByText('Expired')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 orders');
    // One page only: both buttons are disabled.
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();

    fireEvent.click(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' }));
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        '/admin/orders/3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
      ),
    );
  });

  it('offers the completed status, which asks for paid and refunded orders together', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/orders?*': ok({ items: [], nextCursor: null, prevCursor: null }) },
    });
    renderAt('/admin/orders');
    await screen.findByText('No orders yet');
    await chooseOption('Status', 'Completed (paid or refunded)');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').status).toBe('completed'));
  });

  it('sends the filters, search, sort and cursor to the server and keeps them in the URL', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': (request) => {
          const cursor = new URLSearchParams(request.path.split('?')[1]).get('cursor');
          return orderPage([orderRow()], {
            nextCursor: cursor === 'page-2' ? null : 'page-2',
            prevCursor: cursor === 'page-2' ? 'page-1' : null,
          });
        },
      },
    });
    const router = renderAt('/admin/orders');
    await screen.findByRole('table', { name: 'Orders' });
    expect(lastQuery(requests, '/admin/orders')).toEqual({
      limit: '20',
      sort: 'createdAt',
      dir: 'desc',
    });
    // The first page has nowhere to go back to.
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled();

    await chooseOption('Status', 'Paid');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').status).toBe('paid'));
    await chooseOption('Currency', 'EUR');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').currency).toBe('EUR'));
    await pickDate('Created from', '2026-12-01');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').from).toBe('2026-12-01'));
    await pickDate('Created to', '2026-12-04');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').to).toBe('2026-12-04'));
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search by order ID or customer email' }),
      {
        target: { value: '  grace@  ' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() =>
      expect(lastQuery(requests, '/admin/orders')).toMatchObject({
        status: 'paid',
        currency: 'EUR',
        from: '2026-12-01',
        to: '2026-12-04',
        search: 'grace@',
      }),
    );
    expect(lastQuery(requests, '/admin/orders').cursor).toBeUndefined();
    expect(router.state.location.search).toContain('search=grace%40');

    // Next asks for the cursor the server gave and keeps it in the URL.
    await waitFor(() => expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').cursor).toBe('page-2'));
    expect(router.state.location.search).toContain('cursor=page-2');
    await waitFor(() => expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled());
    expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled();

    // Previous goes back with the previous cursor; the browser's Back button does the same.
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }));
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').cursor).toBe('page-1'));
    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled());
    expect(router.state.location.search).toContain('cursor=page-2');

    // A new filter goes back to the first page: the cursor is dropped.
    await chooseOption('Status', 'Expired');
    await waitFor(() => {
      const query = lastQuery(requests, '/admin/orders');
      expect(query.status).toBe('expired');
      expect(query.cursor).toBeUndefined();
    });
    expect(router.state.location.search).not.toContain('cursor=');

    // So does a new sort. The old page's Next stays disabled until the new answer renders.
    await waitFor(() => expect(screen.getByRole('button', { name: /Next/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled());
    expect(router.state.location.search).toContain('cursor=page-2');
    fireEvent.click(
      within(screen.getByRole('columnheader', { name: /Total/ })).getByRole('button'),
    );
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').sort).toBe('totalMinor'));
    expect(lastQuery(requests, '/admin/orders').cursor).toBeUndefined();
    expect(router.state.location.search).not.toContain('cursor=');

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    // The unfiltered page is already cached, so the proof is the URL and the controls.
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Any status'),
    );
    expect(router.state.location.search).not.toContain('status=');
    expect(
      screen.getByRole('searchbox', { name: 'Search by order ID or customer email' }),
    ).toHaveValue('');
  });

  it('opens the page of the cursor in the URL, so a reload shows the same page', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': orderPage([orderRow()], { prevCursor: 'page-1', nextCursor: null }),
      },
    });
    renderAt('/admin/orders?cursor=page-2&status=paid');
    await screen.findByRole('table', { name: 'Orders' });
    expect(lastQuery(requests, '/admin/orders')).toMatchObject({
      cursor: 'page-2',
      status: 'paid',
    });
    expect(screen.getByRole('button', { name: /Previous/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled();
  });

  it('keeps the page size in the URL, goes back to the first page when it changes, and jumps to Last and First', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': (request) => {
          const cursor = new URLSearchParams(request.path.split('?')[1]).get('cursor');
          return orderPage([orderRow()], {
            nextCursor: cursor === 'last' ? null : 'page-2',
            prevCursor: cursor ? 'page-1' : null,
          });
        },
      },
    });
    const router = renderAt('/admin/orders?limit=50&cursor=page-2');
    await screen.findByRole('table', { name: 'Orders' });
    expect(lastQuery(requests, '/admin/orders').limit).toBe('50');
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('50');

    await chooseOption('Rows per page', '10');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').limit).toBe('10'));
    expect(lastQuery(requests, '/admin/orders').cursor).toBeUndefined();
    expect(router.state.location.search).toBe('?limit=10');

    fireEvent.click(screen.getByRole('button', { name: 'Last page of orders' }));
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').cursor).toBe('last'));
    expect(router.state.location.search).toBe('?limit=10&cursor=last');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Last page of orders' })).toBeDisabled(),
    );
    expect(screen.getByRole('button', { name: 'First page of orders' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'First page of orders' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Last page of orders' })).toBeEnabled(),
    );
    expect(router.state.location.search).toBe('?limit=10');

    await chooseOption('Rows per page', '20');
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').limit).toBe('20'));
    expect(router.state.location.search).toBe('');
  });

  it('brings the page size and the page back with the browser Back button', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/orders?*': orderPage([orderRow()], { prevCursor: 'page-1' }) },
    });
    const router = renderAt('/admin/orders?limit=50&cursor=page-2');
    await screen.findByRole('table', { name: 'Orders' });

    await chooseOption('Rows per page', '10');
    await waitFor(() => expect(router.state.location.search).toBe('?limit=10'));
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').limit).toBe('10'));

    await act(async () => {
      await router.navigate(-1);
    });
    await waitFor(() => expect(router.state.location.search).toBe('?limit=50&cursor=page-2'));
    // The page of that address is still cached, so the proof is the address and the control.
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('50'),
    );
  });

  it('reads a page size the select does not offer as 20', async () => {
    for (const raw of ['30', 'abc']) {
      const requests = mockApi({
        user: ADMIN,
        routes: { 'GET /admin/orders?*': orderPage([orderRow()]) },
      });
      const view = renderAt(`/admin/orders?limit=${raw}`);
      await screen.findByRole('table', { name: 'Orders' });
      expect(lastQuery(requests, '/admin/orders').limit).toBe('20');
      expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveTextContent('20');
      expect(view.state.location.search).toBe(`?limit=${raw}`);
      cleanup();
    }
  });

  it('offers the first page again when the cursor in the URL is refused', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': (request) =>
          request.path.includes('cursor=')
            ? problem(400, 'INVALID_CURSOR', 'The cursor is not valid for this list.')
            : orderPage([orderRow()]),
      },
    });
    const router = renderAt('/admin/orders?cursor=stale');
    fireEvent.click(await screen.findByRole('button', { name: 'Back to the first page' }));
    await screen.findByRole('table', { name: 'Orders' });
    expect(router.state.location.search).not.toContain('cursor=');
    expect(lastQuery(requests, '/admin/orders').cursor).toBeUndefined();
  });

  it('sorts on the server when a header is activated, and tells assistive tech which column is sorted', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/orders?*': orderPage([orderRow()]) },
    });
    renderAt('/admin/orders');
    const table = await screen.findByRole('table', { name: 'Orders' });
    const created = within(table).getByRole('columnheader', { name: /Created/ });
    expect(created).toHaveAttribute('aria-sort', 'descending');
    const total = within(table).getByRole('columnheader', { name: /Total/ });
    expect(total).toHaveAttribute('aria-sort', 'none');

    fireEvent.click(within(total).getByRole('button'));
    await waitFor(() =>
      expect(lastQuery(requests, '/admin/orders')).toMatchObject({
        sort: 'totalMinor',
        dir: 'desc',
      }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole('table', { name: 'Orders' })).getByRole('columnheader', {
          name: /Total/,
        }),
      ).toHaveAttribute('aria-sort', 'descending'),
    );
    fireEvent.click(
      within(screen.getByRole('columnheader', { name: /Total/ })).getByRole('button'),
    );
    await waitFor(() => expect(lastQuery(requests, '/admin/orders').dir).toBe('asc'));
    // The text columns are not sortable by the server, so they are not buttons.
    expect(
      within(within(table).getByRole('columnheader', { name: 'Customer email' })).queryByRole(
        'button',
      ),
    ).toBeNull();
  });

  it('puts a wide table in its own scroll container, never the page', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': orderPage([orderRow()]) } });
    renderAt('/admin/orders');
    const table = await screen.findByRole('table', { name: 'Orders' });
    expect(table.parentElement).toHaveClass('overflow-x-auto');
    expect(table.style.minWidth).toBe('48rem');
  });

  it('says what to do when nothing matches, and when there are no orders at all', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': orderPage([]) } });
    renderAt('/admin/orders?status=paid');
    expect(await screen.findByText('No orders match these filters')).toBeInTheDocument();
    expect(screen.getByText('Loosen or clear the filters to see more.')).toBeInTheDocument();
  });

  it('shows an empty state with no filters', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': orderPage([]) } });
    renderAt('/admin/orders');
    expect(await screen.findByText('No orders yet')).toBeInTheDocument();
  });

  it('shows an error with a retry', async () => {
    let fail = true;
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': () =>
          fail ? problem(500, 'INTERNAL_ERROR', 'Boom') : orderPage([orderRow()]),
      },
    });
    renderAt('/admin/orders');
    expect(await screen.findByText(/We could not load the orders/)).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Orders' })).toBeInTheDocument();
  });

  it('says "Too many requests, try again in a moment" when the server answers 429', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': {
          ...problem(429, 'RATE_LIMITED', 'Too many requests, try again in a moment.'),
          headers: { 'Retry-After': '30' },
        },
      },
    });
    renderAt('/admin/orders');
    expect(
      await screen.findByText('Too many requests, try again in a moment.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says "Too many requests" too when a refresh fails while the last list is still on screen', async () => {
    let limited = false;
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/orders?*': () =>
          limited
            ? problem(429, 'RATE_LIMITED', 'Too many requests, try again in a moment.')
            : orderPage([orderRow()]),
      },
    });
    const queryClient = createQueryClient();
    renderAt('/admin/orders', queryClient);
    await screen.findByRole('table', { name: 'Orders' });
    limited = true;
    await act(() => queryClient.refetchQueries());
    expect(
      await screen.findByText('Too many requests, try again in a moment.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/could not be refreshed/)).not.toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Orders' })).toBeInTheDocument();
  });

  it('is reached from the sidebar by keyboard-operable links', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/orders?*': orderPage([]) } });
    renderAt('/admin/orders');
    const nav = await screen.findByRole('navigation', { name: 'Admin' });
    expect(within(nav).getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('admin transactions', () => {
  const attempt = (overrides: Partial<AdminPaymentAttempt> = {}): AdminPaymentAttempt => ({
    id: 'p1',
    orderId: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
    customer: { id: 'c1', name: 'Grace', email: 'grace@example.com' },
    amountMinor: 30960,
    currency: 'GBP',
    outcome: 'succeeded',
    reason: null,
    provider: 'mock',
    providerReference: 'mock_ch_1',
    createdAt: at,
    ...overrides,
  });

  it('lists attempts with order, amount, outcome and time, and sends its filters to the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/transactions?*': ok({
          items: [
            attempt(),
            attempt({
              id: 'p2',
              outcome: 'failed',
              reason: 'card_declined',
              providerReference: null,
            }),
          ],
          nextCursor: null,
          prevCursor: null,
        } satisfies AdminTransactionListResponse),
      },
    });
    renderAt('/admin/transactions');
    const table = await screen.findByRole('table', { name: 'Payment attempts' });
    expect(within(table).getAllByText('£309.60')).toHaveLength(2);
    expect(within(table).getByText('Succeeded')).toBeInTheDocument();
    expect(within(table).getByText('Failed')).toBeInTheDocument();
    expect(within(table).getByText('Card declined')).toBeInTheDocument();
    expect(within(table).getAllByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveLength(2);

    await chooseOption('Outcome', 'Failed');
    await waitFor(() => expect(lastQuery(requests, '/admin/transactions').outcome).toBe('failed'));
    fireEvent.click(
      within(screen.getByRole('columnheader', { name: /Amount/ })).getByRole('button'),
    );
    await waitFor(() =>
      expect(lastQuery(requests, '/admin/transactions').sort).toBe('amountMinor'),
    );
  });
});

const customerRow = (overrides: Partial<AdminCustomer> = {}): AdminCustomer => ({
  id: 'c1',
  name: 'Grace Thompson',
  email: 'grace@example.com',
  status: 'active',
  suspensionReason: null,
  suspendedAt: null,
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  completedOrdersCount: 3,
  abandonedOrdersCount: 1,
  hasPendingOrder: false,
  createdAt: at,
  updatedAt: at,
  ...overrides,
});
const customerPage = (items: AdminCustomer[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminCustomerListResponse);

describe('admin customers', () => {
  it('lists customers, marks the one with a pending order, and searches on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': customerPage([
          customerRow(),
          customerRow({ id: 'c2', name: 'Ada', email: 'ada@example.com', hasPendingOrder: true }),
        ]),
      },
    });
    renderAt('/admin/customers');
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect(within(table).getByText('Pending')).toBeInTheDocument();
    expect(within(table).getAllByText('United Kingdom', { selector: 'span' })).toHaveLength(2);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name or email' }), {
      target: { value: 'ada' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(lastQuery(requests, '/admin/customers').search).toBe('ada'));
    await chooseOption('Delivery country', 'Ireland');
    await waitFor(() => expect(lastQuery(requests, '/admin/customers').country).toBe('IE'));
  });

  it('edits only the fields that changed and shows the saved list again', async () => {
    let customers = [customerRow()];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': () => customerPage(customers),
        'PATCH /admin/customers/c1': (request) => {
          customers = [customerRow({ ...(request.body as object) })];
          return ok({ customer: customers[0] });
        },
      },
    });
    renderAt('/admin/customers');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Grace Thompson' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Grace Thompson' });
    const save = within(dialog).getByRole('button', { name: 'Save customer' });
    expect(save).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Grace Hopper' } });
    await chooseOption('Delivery country', 'Ireland', dialog);
    await chooseOption('Currency', 'Euro (EUR, €)', dialog);
    fireEvent.click(save);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const patch = requests.find((request) => request.method === 'PATCH');
    expect(patch?.body).toEqual({
      name: 'Grace Hopper',
      deliveryCountry: 'IE',
      orderCurrency: 'EUR',
    });
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
  });

  it('locks country and currency, with the reason, while the customer has a pending order', async () => {
    mockApi({
      user: ADMIN,
      routes: { 'GET /admin/customers?*': customerPage([customerRow({ hasPendingOrder: true })]) },
    });
    renderAt('/admin/customers');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Grace Thompson' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Delivery country')).toBeDisabled();
    expect(within(dialog).getByLabelText('Currency')).toBeDisabled();
    expect(
      within(dialog).getByText(/locked while this customer has a pending order/),
    ).toBeInTheDocument();
    // The name and email stay editable.
    expect(within(dialog).getByLabelText('Name')).toBeEnabled();
    expect(within(dialog).getByLabelText('Email')).toBeEnabled();
  });

  it('explains a 409 from the server and an email that is taken', async () => {
    const answers = [
      problem(409, 'CUSTOMER_HAS_PENDING_ORDER', 'locked'),
      problem(409, 'CUSTOMER_EMAIL_TAKEN', 'taken'),
    ];
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/customers?*': customerPage([customerRow()]),
        'PATCH /admin/customers/c1': () => answers.shift() as FakeResponse,
      },
    });
    renderAt('/admin/customers');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Grace Thompson' }));
    const dialog = await screen.findByRole('dialog');
    await chooseOption('Delivery country', 'Ireland', dialog);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save customer' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /pending order, so the delivery country and currency cannot change/,
    );

    fireEvent.change(within(dialog).getByLabelText('Email'), {
      target: { value: 'other@example.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save customer' }));
    expect(
      await within(dialog).findByText('Another customer already has this email.'),
    ).toBeInTheDocument();
  });

  it('checks the email before sending anything', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/customers?*': customerPage([customerRow()]) },
    });
    renderAt('/admin/customers');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Grace Thompson' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save customer' }));
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
  });
});

const productRow = (overrides: Partial<AdminProduct> = {}): AdminProduct => ({
  id: 'pr1',
  name: 'Oak Coffee Table',
  shortDescription: 'Solid oak.',
  category: 'furniture',
  icon: null,
  priceList: { gbpMinor: 21000, eurMinor: 24000 },
  inStock: 25,
  allowSellingWhenOutOfStock: false,
  heldByPendingOrders: 3,
  updatedAt: at,
  ...overrides,
});
const productPage = (items: AdminProduct[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminProductListResponse);

describe('admin products', () => {
  it('lists products with prices, stock and what pending orders hold, and filters on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': productPage([
          productRow(),
          productRow({
            id: 'pr2',
            name: 'Lamp',
            inStock: 0,
            category: null,
            priceList: { eurMinor: 3000 },
            heldByPendingOrders: 0,
          }),
        ]),
      },
    });
    renderAt('/admin/products');
    const table = await screen.findByRole('table', { name: 'Products' });
    expect(within(table).getByText('£210.00')).toBeInTheDocument();
    expect(within(table).getByText('No GBP price')).toBeInTheDocument();
    expect(within(table).getByText('Out of stock')).toBeInTheDocument();
    expect(
      within(table).getByRole('columnheader', { name: /Held by pending orders/ }),
    ).toBeInTheDocument();

    await chooseOption('Stock', 'Out of stock');
    await waitFor(() => expect(lastQuery(requests, '/admin/products').stock).toBe('out'));
    await chooseOption('Category', 'No category');
    await waitFor(() => expect(lastQuery(requests, '/admin/products').category).toBe('none'));
    expect(lastQuery(requests, '/admin/products')).toMatchObject({ sort: 'name', dir: 'asc' });
  });

  it('sets stock as an absolute number, converts prices to minor units, and sends only what changed', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': productPage([productRow()]),
        'PATCH /admin/products/pr1': ok({ product: productRow({ inStock: 100 }) }),
      },
    });
    renderAt('/admin/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Oak Coffee Table' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Oak Coffee Table' });
    expect(within(dialog).getByLabelText('Price in GBP (£)')).toHaveValue('210.00');
    expect(within(dialog).getByText(/3 units are held by pending orders/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Stock available now'), {
      target: { value: '100' },
    });
    fireEvent.change(within(dialog).getByLabelText('Price in GBP (£)'), {
      target: { value: '199.99' },
    });
    fireEvent.change(within(dialog).getByLabelText('Price in EUR (€)'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByLabelText(/Allow selling when out of stock/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      inStock: 100,
      priceList: { gbpMinor: 19999, eurMinor: null },
      allowSellingWhenOutOfStock: true,
    });
  });

  it('saves a name change on an oversold product without touching its negative stock', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': productPage([productRow({ inStock: -2 })]),
        'PATCH /admin/products/pr1': ok({
          product: productRow({ inStock: -2, name: 'Oak Table' }),
        }),
      },
    });
    renderAt('/admin/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Oak Coffee Table' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Oak Coffee Table' });
    expect(within(dialog).getByLabelText('Stock available now')).toHaveValue(-2);

    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Oak Table' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      name: 'Oak Table',
    });
  });

  it('refuses bad input before sending: a negative stock, a bad price, and no price at all', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/products?*': productPage([productRow()]) },
    });
    renderAt('/admin/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Oak Coffee Table' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Stock available now'), {
      target: { value: '-4' },
    });
    fireEvent.change(within(dialog).getByLabelText('Price in GBP (£)'), {
      target: { value: '1.234' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));
    expect(await within(dialog).findByText(/Enter a whole number from 0 to/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Enter a price such as 12.50/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Stock available now'), {
      target: { value: '5' },
    });
    fireEvent.change(within(dialog).getByLabelText('Price in GBP (£)'), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText('Price in EUR (€)'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));
    expect(
      await within(dialog).findByText('A product needs a price in at least one currency.'),
    ).toBeInTheDocument();
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
  });

  it('shows the server reason when a name is taken', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/products?*': productPage([productRow()]),
        'PATCH /admin/products/pr1': problem(409, 'PRODUCT_NAME_TAKEN', 'taken'),
      },
    });
    renderAt('/admin/products');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Oak Coffee Table' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Lamp' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save product' }));
    expect(
      await within(dialog).findByText('Another product already has this name.'),
    ).toBeInTheDocument();
  });
});

const couponRow = (overrides: Partial<AdminCoupon> = {}): AdminCoupon => ({
  id: 'cp1',
  code: 'WELCOME10',
  discountPercentage: 10,
  category: null,
  expiresAt: null,
  expired: false,
  maxRedemptions: 5,
  assignedCount: 2,
  redemptions: { reserved: 1, consumed: 2, released: 0 },
  createdAt: at,
  ...overrides,
});
const couponPage = (items: AdminCoupon[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminCouponListResponse);

describe('admin coupons list and create', () => {
  it('lists coupons with status, customers and usage, and filters by status on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons?*': couponPage([
          couponRow(),
          couponRow({
            id: 'cp2',
            code: 'OLD25',
            expired: true,
            expiresAt: at,
            maxRedemptions: null,
          }),
        ]),
      },
    });
    renderAt('/admin/coupons');
    const table = await screen.findByRole('table', { name: 'Coupons' });
    expect(within(table).getByText('Active')).toBeInTheDocument();
    expect(within(table).getByText('Expired')).toBeInTheDocument();
    expect(within(table).getByText(/of 5/)).toHaveTextContent('3 of 5');
    expect(within(table).getByText(/\(no limit\)/)).toHaveTextContent('3 (no limit)');
    expect(within(table).getByRole('link', { name: 'Open coupon WELCOME10' })).toHaveAttribute(
      'href',
      '/admin/coupons/cp1',
    );

    await chooseOption('Status', 'Expired');
    await waitFor(() => expect(lastQuery(requests, '/admin/coupons').status).toBe('expired'));
  });

  it('creates a coupon: checks the form, sends the coupon, and shows the new list', async () => {
    let coupons: AdminCoupon[] = [];
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons?*': () => couponPage(coupons),
        'POST /admin/coupons': (request) => {
          coupons = [couponRow({ code: (request.body as { code: string }).code })];
          return { status: 201, body: coupons[0] };
        },
      },
    });
    renderAt('/admin/coupons');
    expect(await screen.findByText('No coupons yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New coupon' }));
    const dialog = await screen.findByRole('dialog', { name: 'New coupon' });

    fireEvent.change(within(dialog).getByLabelText('Code'), { target: { value: 'ab' } });
    fireEvent.change(within(dialog).getByLabelText('Discount (%)'), { target: { value: '150' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create coupon' }));
    expect(await within(dialog).findByText(/Use 3 to 40 letters/)).toBeInTheDocument();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);

    fireEvent.change(within(dialog).getByLabelText('Code'), { target: { value: 'spring15' } });
    fireEvent.change(within(dialog).getByLabelText('Discount (%)'), { target: { value: '15' } });
    await chooseOption('Applies to', 'Furniture only', dialog);
    fireEvent.change(within(dialog).getByLabelText('Most uses (optional)'), {
      target: { value: '20' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create coupon' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.find((request) => request.method === 'POST')?.body).toEqual({
      code: 'SPRING15',
      discountPercentage: 15,
      category: 'furniture',
      expiresAt: null,
      maxRedemptions: 20,
    });
    expect(await screen.findByRole('link', { name: 'Open coupon SPRING15' })).toBeInTheDocument();
  });

  it('refuses an expiry in the past before sending', async () => {
    const requests = mockApi({ user: ADMIN, routes: { 'GET /admin/coupons?*': couponPage([]) } });
    renderAt('/admin/coupons');
    fireEvent.click(await screen.findByRole('button', { name: 'New coupon' }));
    const dialog = await screen.findByRole('dialog', { name: 'New coupon' });
    fireEvent.change(within(dialog).getByLabelText('Code'), { target: { value: 'OLDNEWS' } });
    await pickDate('Expires (optional)', todayIso(), dialog);
    fireEvent.change(within(dialog).getByLabelText('Expiry time'), { target: { value: '00:00' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create coupon' }));
    expect(await within(dialog).findByText('Choose a time in the future.')).toBeInTheDocument();
    expect(requests.some((request) => request.method === 'POST')).toBe(false);
  });

  it('says when a code is taken, next to the code field', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/coupons?*': couponPage([]),
        'POST /admin/coupons': problem(409, 'COUPON_CODE_TAKEN', 'taken'),
      },
    });
    renderAt('/admin/coupons');
    fireEvent.click(await screen.findByRole('button', { name: 'New coupon' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Code'), { target: { value: 'WELCOME10' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create coupon' }));
    expect(
      await within(dialog).findByText('A coupon with this code already exists.'),
    ).toBeInTheDocument();
  });
});

const auditRow = (overrides: Partial<AdminAuditEntry> = {}): AdminAuditEntry => ({
  id: 1,
  occurredAt: at,
  category: 'system',
  action: 'system.setting_updated',
  outcome: 'success',
  actor: { type: 'admin', id: 'a1', label: 'Seed Admin (seed-admin@example.com)' },
  target: { type: 'setting', id: 'refundWindowDays' },
  requestId: 'req-12345678',
  metadata: { changes: { refundWindowDays: { from: 30, to: 14 } }, ip: '127.0.0.1' },
  ...overrides,
});
const auditPage = (items: AdminAuditEntry[]): FakeResponse =>
  ok({ items, nextCursor: null, prevCursor: null } satisfies AdminAuditListResponse);

describe('admin audit log', () => {
  it('lists rows with action, actor and target, and filters on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/audit?*': auditPage([
          auditRow(),
          auditRow({
            id: 2,
            category: 'order',
            action: 'order.created',
            actor: { type: 'anonymous', id: null, label: 'Visitor' },
            target: { type: 'order', id: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333' },
            metadata: {},
          }),
        ]),
      },
    });
    renderAt('/admin/audit');
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(within(table).getByText('Setting changed')).toBeInTheDocument();
    expect(within(table).getByText('Seed Admin (seed-admin@example.com)')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Open order 3F2A9C1B' })).toBeInTheDocument();

    await chooseOption('Category', 'Orders');
    await waitFor(() => expect(lastQuery(requests, '/admin/audit').category).toBe('order'));
    await chooseOption('Actor type', 'Admin');
    await waitFor(() => expect(lastQuery(requests, '/admin/audit').actorType).toBe('admin'));
    await chooseOption('Target type', 'Order');
    await waitFor(() => expect(lastQuery(requests, '/admin/audit').targetType).toBe('order'));
    await pickDate('From', '2026-12-01');
    await waitFor(() => expect(lastQuery(requests, '/admin/audit').from).toBe('2026-12-01'));
    const targetId = screen.getByLabelText('Target ID');
    fireEvent.change(targetId, { target: { value: 'abc-123' } });
    fireEvent.keyDown(targetId, { key: 'Enter' });
    await waitFor(() =>
      expect(lastQuery(requests, '/admin/audit')).toMatchObject({
        category: 'order',
        actorType: 'admin',
        targetType: 'order',
        from: '2026-12-01',
        targetId: 'abc-123',
      }),
    );
  });

  it('flips the time order on the server', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: { 'GET /admin/audit?*': auditPage([auditRow()]) },
    });
    renderAt('/admin/audit');
    const table = await screen.findByRole('table', { name: 'Audit log' });
    expect(within(table).getByRole('columnheader', { name: /Time/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    fireEvent.click(
      within(within(table).getByRole('columnheader', { name: /Time/ })).getByRole('button'),
    );
    await waitFor(() => expect(lastQuery(requests, '/admin/audit').dir).toBe('asc'));
  });

  it("opens a row's metadata with the before and after of each change", async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/audit?*': auditPage([auditRow()]) } });
    renderAt('/admin/audit');
    fireEvent.click(
      await screen.findByRole('button', { name: /Open the details of Setting changed/ }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Setting changed' });
    expect(within(dialog).getAllByText('refundWindowDays').length).toBeGreaterThan(0);
    expect(within(dialog).getByText('Before')).toBeInTheDocument();
    expect(within(dialog).getByText('30')).toBeInTheDocument();
    expect(within(dialog).getByText('14')).toBeInTheDocument();
    expect(within(dialog).getByText('127.0.0.1')).toBeInTheDocument();
    expect(within(dialog).getByText('req-12345678')).toBeInTheDocument();
  });

  it('never renders metadata as markup', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/audit?*': auditPage([
          auditRow({
            metadata: {
              changes: {
                bodyMarkdown: { from: '<img src=x onerror=alert(1)>', to: '<b>bold</b>' },
              },
            },
          }),
        ]),
      },
    });
    renderAt('/admin/audit');
    fireEvent.click(await screen.findByRole('button', { name: /Open the details/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(dialog.querySelector('img')).toBeNull();
    expect(dialog.querySelector('b')).toBeNull();
  });
});
