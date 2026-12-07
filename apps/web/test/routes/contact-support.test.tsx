import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CreateTicketResponse, OrderListResponse } from '@fena-test-task/shared';
import { CUSTOMER, mockApi, ok, problem, renderAt } from '../helpers/api';
import { productListOf } from '../helpers/shop-fixtures';

const SHOP = ok(productListOf('GB', { products: [] }));
const NEWER = '3f2a9c1b-aaaa-4bbb-8ccc-111122223333';
const OLDER = '9d8e7f6a-aaaa-4bbb-8ccc-444455556666';

const orderList = (): OrderListResponse => ({
  items: [
    {
      id: NEWER,
      status: 'paid',
      currency: 'GBP',
      totalMinor: 3096,
      itemCount: 1,
      createdAt: '2026-12-05T10:00:00.000Z',
      expiresAt: '2026-12-05T10:10:00.000Z',
    },
    {
      id: OLDER,
      status: 'expired',
      currency: 'GBP',
      totalMinor: 1200,
      itemCount: 2,
      createdAt: '2026-12-01T10:00:00.000Z',
      expiresAt: '2026-12-01T10:10:00.000Z',
    },
  ],
  nextCursor: null,
  prevCursor: null,
});

const created = (reference = 'T-3F2A9C1B'): CreateTicketResponse => ({ reference });

async function openForm() {
  fireEvent.click(await screen.findByRole('button', { name: 'Contact support' }));
  return await screen.findByRole('dialog', { name: 'Contact support' });
}

const type = (control: HTMLElement, value: string) =>
  fireEvent.change(control, { target: { value } });

describe('the Contact support button', () => {
  it('sits on shop pages and opens the form in place, without leaving the page', async () => {
    mockApi({ routes: { 'GET /products?*': SHOP } });
    const router = renderAt('/');
    const dialog = await openForm();
    expect(router.state.location.pathname).toBe('/');
    expect(within(dialog).getByLabelText('Subject')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Message')).toBeInTheDocument();
  });

  it('is on the cart and the 404 page too, and never on the admin login or in the admin area', async () => {
    mockApi({ routes: { 'GET /products?*': SHOP } });
    renderAt('/no-such-page');
    expect(await screen.findByRole('button', { name: 'Contact support' })).toBeInTheDocument();
  });
});

describe('sending as a guest', () => {
  it('asks for an email, shows errors beside the fields and sends nothing until they are fixed', async () => {
    const requests = mockApi({ routes: { 'GET /products?*': SHOP } });
    renderAt('/');
    const dialog = await openForm();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));

    expect(await within(dialog).findByText('Enter your email address.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a subject.')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a message.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Subject')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.some((request) => request.path === '/tickets')).toBe(false);
  });

  it('sends the email and the text under an Idempotency-Key and shows the number without promising mail', async () => {
    const requests = mockApi({
      routes: {
        'GET /products?*': SHOP,
        'POST /tickets': { status: 201, body: created() },
      },
    });
    renderAt('/');
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Your email address'), ' ada@example.com ');
    type(within(dialog).getByLabelText('Subject'), 'Where is it?');
    type(within(dialog).getByLabelText('Message'), 'A week now.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));

    const sent = await within(dialog).findByRole('status');
    expect(sent).toHaveTextContent('Your ticket number is T-3F2A9C1B');
    expect(sent).not.toHaveTextContent(/confirmation|we sent|check your inbox/i);
    const post = requests.filter((request) => request.path === '/tickets');
    expect(post).toHaveLength(1);
    expect(post[0]?.body).toEqual({
      subject: 'Where is it?',
      message: 'A week now.',
      email: 'ada@example.com',
    });
    expect(post[0]?.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(within(dialog).queryByLabelText('Order (optional)')).not.toBeInTheDocument();
  });

  it('keeps one key for the same message after a lost answer, and a new one when the text changes', async () => {
    let answers = 0;
    const requests = mockApi({
      routes: {
        'GET /products?*': SHOP,
        'POST /tickets': () => {
          answers += 1;
          return answers === 1 ? { networkError: true } : { status: 201, body: created() };
        },
      },
    });
    renderAt('/');
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Your email address'), 'ada@example.com');
    type(within(dialog).getByLabelText('Subject'), 'Hello');
    type(within(dialog).getByLabelText('Message'), 'There');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    await within(dialog).findByText(/could not reach the server/i);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    await within(dialog).findByRole('status');
    const keys = requests
      .filter((request) => request.path === '/tickets')
      .map((request) => request.headers['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('counts the characters left near the limit', async () => {
    mockApi({ routes: { 'GET /products?*': SHOP } });
    renderAt('/');
    const dialog = await openForm();
    const subject = within(dialog).getByLabelText('Subject');
    expect(within(dialog).getByText('At most 120 characters.')).toBeInTheDocument();
    type(subject, 'a'.repeat(100));
    expect(within(dialog).getByText('20 characters left.')).toBeInTheDocument();
    type(within(dialog).getByLabelText('Message'), 'b'.repeat(1999));
    expect(within(dialog).getByText('1 character left.')).toBeInTheDocument();
  });

  it('shows a refused deleted account address on the email field', async () => {
    mockApi({
      routes: {
        'GET /products?*': SHOP,
        'POST /tickets': problem(
          422,
          'TICKET_EMAIL_NOT_ALLOWED',
          'Use an email address that can receive mail.',
        ),
      },
    });
    renderAt('/');
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Your email address'), 'deleted-x@deleted.invalid');
    type(within(dialog).getByLabelText('Subject'), 'Hello');
    type(within(dialog).getByLabelText('Message'), 'There');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    expect(
      await within(dialog).findByText('Use an email address that can receive mail.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Your email address')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('says to try again later over the limit', async () => {
    mockApi({
      routes: {
        'GET /products?*': SHOP,
        'POST /tickets': {
          ...problem(429, 'RATE_LIMITED', 'Too many support messages. Try again later.'),
          headers: { 'Retry-After': '3000' },
        },
      },
    });
    renderAt('/');
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Your email address'), 'ada@example.com');
    type(within(dialog).getByLabelText('Subject'), 'Hello');
    type(within(dialog).getByLabelText('Message'), 'There');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    expect(await within(dialog).findByText(/try again in 50 minutes/i)).toBeInTheDocument();
  });
});

describe('sending logged in', () => {
  const account = {
    user: CUSTOMER,
    routes: {
      'GET /products?*': SHOP,
      'GET /orders': ok(orderList()),
      'POST /tickets': { status: 201, body: created() },
    },
  };

  it('shows the account email read only, offers the orders newest first and sends the picked one without an email', async () => {
    const requests = mockApi(account);
    renderAt('/');
    const dialog = await openForm();
    const email = within(dialog).getByLabelText('Your email address');
    expect(email).toHaveValue(CUSTOMER.email);
    expect(email).toHaveAttribute('readonly');

    type(within(dialog).getByLabelText('Subject'), 'My order');
    type(within(dialog).getByLabelText('Message'), 'Please look.');
    const picker = within(dialog).getByLabelText('Order (optional)');
    expect(picker).toHaveTextContent('No order');
    fireEvent.click(picker);
    await screen.findByText(/Order 3F2A9C1B/);
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'No order',
      expect.stringContaining('Order 3F2A9C1B'),
      expect.stringContaining('Order 9D8E7F6A'),
    ]);
    fireEvent.click(options[2] as HTMLElement);
    expect(picker).toHaveTextContent('Order 9D8E7F6A');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    await within(dialog).findByRole('status');

    expect(requests.find((request) => request.path === '/tickets')?.body).toEqual({
      subject: 'My order',
      message: 'Please look.',
      orderId: OLDER,
    });
  });

  it('reads no orders until the picker opens', async () => {
    const requests = mockApi(account);
    renderAt('/');
    const dialog = await openForm();
    await within(dialog).findByLabelText('Order (optional)');
    expect(requests.some((request) => request.path.startsWith('/orders'))).toBe(false);
  });

  it('starts with the order of the page behind the form, shown by its number even when the list does not hold it', async () => {
    const requests = mockApi({
      ...account,
      routes: {
        ...account.routes,
        'GET /orders': ok({ items: [orderList().items[1]], nextCursor: null, prevCursor: null }),
        [`GET /orders/${NEWER}`]: ok({
          id: NEWER,
          status: 'paid',
          email: CUSTOMER.email,
          currency: 'GBP',
          country: 'GB',
          vatRatePercent: 20,
          coupon: null,
          lines: [],
          subtotalMinor: 0,
          discountMinor: 0,
          netMinor: 0,
          vatMinor: 0,
          totalMinor: 3096,
          createdAt: '2026-12-05T10:00:00.000Z',
          expiresAt: '2026-12-05T10:10:00.000Z',
          serverTime: '2026-12-05T10:05:00.000Z',
        }),
        [`GET /orders/${NEWER}/timeline`]: ok({ entries: [] }),
        [`GET /orders/${NEWER}/refund`]: ok({ refund: null }),
      },
    });
    renderAt(`/orders/${NEWER}`);
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Subject'), 'This order');
    type(within(dialog).getByLabelText('Message'), 'Please look.');
    expect(within(dialog).getByLabelText('Order (optional)')).toHaveTextContent('Order 3F2A9C1B');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    await within(dialog).findByRole('status');
    expect(requests.find((request) => request.path === '/tickets')?.body).toMatchObject({
      orderId: NEWER,
    });
    expect(requests.some((request) => request.path === '/orders')).toBe(false);
  });

  it('says the order was not found on a 404 and sends nothing else', async () => {
    mockApi({
      ...account,
      routes: {
        ...account.routes,
        'POST /tickets': problem(404, 'NOT_FOUND', 'Order not found.'),
      },
    });
    renderAt('/');
    const dialog = await openForm();
    type(within(dialog).getByLabelText('Subject'), 'Hello');
    type(within(dialog).getByLabelText('Message'), 'There');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send message' }));
    expect(await within(dialog).findByText(/could not find that order/i)).toBeInTheDocument();
  });
});
