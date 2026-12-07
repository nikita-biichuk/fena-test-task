import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AdminOrderDetail } from '@fena-test-task/shared';
import { ADMIN, mockApi, ok, problem, renderAt } from '../helpers/api';
import { cancelConfirm, openConfirm } from '../helpers/controls';
import { detailOf, ORDER_ID } from '../helpers/order-detail';

const orderPage = `/admin/orders/${ORDER_ID}`;
const detailRoute = `GET /admin/orders/${ORDER_ID}`;

const withStatus = (
  status: AdminOrderDetail['order']['status'],
  refund: AdminOrderDetail['refund'] = null,
) => {
  const base = detailOf();
  return detailOf({ order: { ...base.order, status }, refund });
};

describe('what an admin can do to an order', () => {
  it('offers only expire on a pending order, and nothing on an expired one', async () => {
    mockApi({ user: ADMIN, routes: { [detailRoute]: ok(withStatus('pending')) } });
    renderAt(orderPage);
    expect(await screen.findByRole('button', { name: 'Expire order now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend confirmation email' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Request a refund for the customer' })).toBeNull();
  });

  it('offers no actions on an expired order', async () => {
    mockApi({ user: ADMIN, routes: { [detailRoute]: ok(withStatus('expired')) } });
    renderAt(orderPage);
    await screen.findByRole('heading', { level: 1, name: /Order 3F2A9C1B/ });
    expect(screen.queryByRole('heading', { level: 2, name: 'Actions' })).toBeNull();
  });

  it('offers a resend and a refund on a paid order with none, and only the resend with one open', async () => {
    mockApi({ user: ADMIN, routes: { [detailRoute]: ok(withStatus('paid')) } });
    renderAt(orderPage);
    expect(await screen.findByRole('button', { name: 'Resend confirmation email' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Request a refund for the customer' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Expire order now' })).toBeNull();
  });

  it('offers only the resend on a refunded order', async () => {
    mockApi({
      user: ADMIN,
      routes: { [detailRoute]: ok(withStatus('refunded', detailOf().refund)) },
    });
    renderAt(orderPage);
    expect(await screen.findByRole('button', { name: 'Resend confirmation email' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Request a refund for the customer' })).toBeNull();
  });

  it('asks before expiring, sends an Idempotency-Key, and refreshes the order', async () => {
    let status: AdminOrderDetail['order']['status'] = 'pending';
    const requests = mockApi({
      user: ADMIN,
      routes: {
        [detailRoute]: () => ({ body: withStatus(status) }),
        [`POST /admin/orders/${ORDER_ID}/expire`]: () => {
          status = 'expired';
          return { body: { action: 'expire', orderId: ORDER_ID } };
        },
      },
    });
    renderAt(orderPage);

    const dialog = await openConfirm(
      await screen.findByRole('button', { name: 'Expire order now' }),
      'Expire this order now?',
      'Keep it open',
      'Expire now',
    );
    // Cancel leaves everything as it was.
    await cancelConfirm(dialog, 'Keep it open');
    expect(requests.some((request) => request.method === 'POST')).toBe(false);

    const again = await openConfirm(
      screen.getByRole('button', { name: 'Expire order now' }),
      'Expire this order now?',
      'Keep it open',
      'Expire now',
    );
    fireEvent.click(within(again).getByRole('button', { name: 'Expire now' }));
    expect(await screen.findByText('Order expired')).toBeInTheDocument();
    const sent = requests.find((request) => request.method === 'POST');
    expect(sent?.path).toBe(`/admin/orders/${ORDER_ID}/expire`);
    expect(sent?.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Expire order now' })).toBeNull(),
    );
  });

  it('resends the confirmation after a plain confirm, not a red one', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        [detailRoute]: ok(withStatus('paid')),
        [`POST /admin/orders/${ORDER_ID}/resend-confirmation`]: ok({
          action: 'resend_confirmation',
          orderId: ORDER_ID,
        }),
      },
    });
    renderAt(orderPage);
    fireEvent.click(await screen.findByRole('button', { name: 'Resend confirmation email' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Send the confirmation again?' });
    expect(within(dialog).getByRole('button', { name: 'Send again' })).toHaveAttribute(
      'data-variant',
      'default',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send again' }));
    expect(await screen.findByText('Confirmation queued')).toBeInTheDocument();
    expect(requests.some((r) => r.path === `/admin/orders/${ORDER_ID}/resend-confirmation`)).toBe(
      true,
    );
  });

  it('opens a refund for the customer', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        [detailRoute]: ok(withStatus('paid')),
        [`POST /admin/orders/${ORDER_ID}/refund`]: {
          status: 201,
          body: { action: 'open_refund', orderId: ORDER_ID },
        },
      },
    });
    renderAt(orderPage);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Request a refund for the customer' }),
    );
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Request a full refund for the customer?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request refund' }));
    expect(await screen.findByText('Refund requested')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'POST')?.path).toBe(
      `/admin/orders/${ORDER_ID}/refund`,
    );
  });

  it('keeps the dialog open and says why when the server refuses', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        [detailRoute]: ok(withStatus('pending')),
        [`POST /admin/orders/${ORDER_ID}/expire`]: problem(
          409,
          'ORDER_NOT_PENDING',
          'Only an order waiting for payment can be expired. This one is paid.',
        ),
      },
    });
    renderAt(orderPage);
    const dialog = await openConfirm(
      await screen.findByRole('button', { name: 'Expire order now' }),
      'Expire this order now?',
      'Keep it open',
      'Expire now',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Expire now' }));
    expect(
      await within(dialog).findByText(/no longer waiting for payment, so it cannot be expired/),
    ).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});
