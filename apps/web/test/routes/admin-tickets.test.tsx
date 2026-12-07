import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ADMIN, mockApi, ok, problem, renderAt } from '../helpers/api';
import { ticketOf, ticketPage, ticketRow, TICKET_ID } from '../helpers/ticket-fixtures';
import { EMPTY_DASHBOARD } from '../helpers/api';

const ORDER_ID = '9d8e7f6a-aaaa-4bbb-8ccc-444455556666';

describe('the admin tickets list', () => {
  it('lists open tickets by default with the sender, the email, the linked order and a link to each', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/tickets?status=open': ticketPage([
          ticketRow({
            customer: { id: 'c1', name: 'Grace Thompson' },
            email: 'grace@example.com',
            orderId: ORDER_ID,
          }),
          ticketRow({
            id: '5f0f3a52-0000-4000-8000-000000000001',
            reference: 'T-5F0F3A52',
            subject: 'Lost login link',
          }),
        ]),
      },
    });
    renderAt('/admin/tickets');

    const table = await screen.findByRole('table', { name: 'Support tickets' });
    const [first, second] = within(table).getAllByRole('row').slice(1);
    expect(first).toHaveTextContent('T-3F2A9C1B');
    expect(
      within(first as HTMLElement).getByRole('link', { name: 'Open customer Grace Thompson' }),
    ).toHaveAttribute('href', '/admin/customers?id=c1');
    expect(first).toHaveTextContent('grace@example.com');
    expect(
      within(first as HTMLElement).getByRole('link', { name: 'Open order 9D8E7F6A' }),
    ).toHaveAttribute('href', `/admin/orders/${ORDER_ID}`);
    expect(second).toHaveTextContent('Guest');
    expect(second).toHaveTextContent('Lost login link');
    expect(
      within(first as HTMLElement).getByRole('link', { name: 'Open ticket T-3F2A9C1B' }),
    ).toHaveAttribute('href', `/admin/tickets/${TICKET_ID}`);
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters by status through the URL and asks the server for it', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/tickets?status=open': ticketPage([ticketRow()]),
        'GET /admin/tickets?status=closed': ticketPage([
          ticketRow({ status: 'closed', closedAt: '2026-12-05T10:00:00.000Z' }),
        ]),
        'GET /admin/tickets?status=all': ticketPage([
          ticketRow(),
          ticketRow({ id: 'x', reference: 'T-00000000', status: 'closed' }),
        ]),
      },
    });
    const router = renderAt('/admin/tickets');
    await screen.findByRole('table', { name: 'Support tickets' });

    fireEvent.click(screen.getByRole('button', { name: 'Closed' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    await waitFor(() => expect(router.state.location.search).toBe('?status=closed'));
    expect(
      await screen.findByText('Closed', { selector: '[data-slot="badge"]' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    await waitFor(() => expect(router.state.location.search).toBe('?status=all'));
    expect(requests.some((request) => request.path === '/admin/tickets?status=all')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('says so when nothing waits', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/tickets?status=open': ticketPage([]) } });
    renderAt('/admin/tickets');
    expect(await screen.findByText('No tickets waiting')).toBeInTheDocument();
  });
});

describe('the open ticket count', () => {
  it('shows beside Tickets in the nav, naming what it counts', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/tickets?status=open': ticketPage([]),
        'GET /admin/tickets/counts': ok({ open: 3 }),
      },
    });
    renderAt('/admin/tickets');
    const nav = await screen.findByRole('navigation', { name: 'Admin' });
    const link = await within(nav).findByRole('link', { name: /^Tickets/ });
    await waitFor(() => expect(link).toHaveTextContent('3, 3 open tickets'));
    expect(link).toHaveAccessibleName('Tickets, 3 open tickets');
  });

  it('shows on the dashboard shortcuts with a link to the list', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/dashboard?range=7d': ok(EMPTY_DASHBOARD),
        'GET /admin/tickets/counts': ok({ open: 2 }),
      },
    });
    renderAt('/admin');
    const shortcuts = await screen.findByRole('region', { name: 'Shortcuts' });
    expect(await within(shortcuts).findByText('2 open')).toBeInTheDocument();
    expect(within(shortcuts).getByRole('link', { name: 'Open the tickets list' })).toHaveAttribute(
      'href',
      '/admin/tickets',
    );
  });
});

describe('the admin ticket page', () => {
  it('shows a guest ticket as plain text with "email not verified" and no customer link', async () => {
    mockApi({
      user: ADMIN,
      routes: { [`GET /admin/tickets/${TICKET_ID}`]: ok({ ticket: ticketOf() }) },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ticket T-3F2A9C1B' }),
    ).toBeInTheDocument();
    const message = screen.getByText(/It has been a week\./);
    // Text with its line breaks, never HTML.
    expect(message).toHaveTextContent('Please <b>help</b>.');
    expect(message.querySelector('b')).toBeNull();
    expect(message.className).toContain('whitespace-pre-wrap');
    expect(screen.getByText('Guest')).toBeInTheDocument();
    expect(screen.getByText('guest@example.com')).toBeInTheDocument();
    expect(screen.getByText('email not verified')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Open customer/ })).not.toBeInTheDocument();
  });

  it('links the customer and the order only when they are on the ticket, and opens a mailto reply', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/tickets/${TICKET_ID}`]: ok({
          ticket: ticketOf({
            customer: { id: 'c1', name: 'Grace Thompson' },
            email: 'grace@example.com',
            orderId: ORDER_ID,
            subject: 'Q&A about #1',
          }),
        }),
      },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);

    expect(
      await screen.findByRole('link', { name: 'Open customer Grace Thompson' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open order 9D8E7F6A' })).toHaveAttribute(
      'href',
      `/admin/orders/${ORDER_ID}`,
    );
    expect(screen.queryByText('email not verified')).not.toBeInTheDocument();
    const reply = screen.getByRole('link', { name: 'Reply by email' });
    expect(reply.getAttribute('href')).toBe(
      `mailto:grace@example.com?subject=${encodeURIComponent('Re: [T-3F2A9C1B] Q&A about #1')}`,
    );
  });

  it('disables Reply and Reopen on an anonymised ticket', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/tickets/${TICKET_ID}`]: ok({
          ticket: ticketOf({
            status: 'closed',
            closedAt: '2026-12-05T10:00:00.000Z',
            anonymised: true,
            email: 'deleted-x@deleted.invalid',
          }),
        }),
      },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);
    expect(await screen.findByRole('button', { name: 'Reply by email' })).toBeDisabled();
    expect(screen.queryByRole('link', { name: 'Reply by email' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reopen ticket' })).toBeDisabled();
  });

  it('closes an open ticket, shows it closed at once and offers Reopen', async () => {
    let status: 'open' | 'closed' = 'open';
    const requests = mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/tickets/${TICKET_ID}`]: () => ok({ ticket: ticketOf({ status }) }),
        [`POST /admin/tickets/${TICKET_ID}/close`]: () => {
          status = 'closed';
          return ok({
            ticket: ticketOf({ status: 'closed', closedAt: '2026-12-05T10:00:00.000Z' }),
          });
        },
        [`POST /admin/tickets/${TICKET_ID}/reopen`]: () => {
          status = 'open';
          return ok({ ticket: ticketOf() });
        },
      },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Close ticket' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reopen ticket' }));
    expect(await screen.findByRole('button', { name: 'Close ticket' })).toBeInTheDocument();
    expect(
      requests.filter((request) => request.method === 'POST').map((request) => request.path),
    ).toEqual([`/admin/tickets/${TICKET_ID}/close`, `/admin/tickets/${TICKET_ID}/reopen`]);
  });

  it('says why a close was refused and shows the ticket as it is', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/tickets/${TICKET_ID}`]: ok({ ticket: ticketOf() }),
        [`POST /admin/tickets/${TICKET_ID}/close`]: problem(
          409,
          'TICKET_ALREADY_CLOSED',
          'This ticket is already closed.',
        ),
      },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Close ticket' }));
    const toast = await screen.findByText('This ticket is already closed. The page was refreshed.');
    expect(toast).toBeInTheDocument();
  });

  it('says a missing ticket is not found', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [`GET /admin/tickets/${TICKET_ID}`]: problem(404, 'NOT_FOUND', 'Ticket not found.'),
      },
    });
    renderAt(`/admin/tickets/${TICKET_ID}`);
    expect(await screen.findByRole('heading', { name: 'Ticket not found' })).toBeInTheDocument();
  });
});
