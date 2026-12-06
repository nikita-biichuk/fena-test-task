import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AccountProfile, SessionUser } from '@fena-test-task/shared';
import { PROFILE } from '../helpers/account-fixtures';
import { CUSTOMER, mockApi, ok, problem, renderAt } from '../helpers/api';
import { TABLE, productListOf, putInCart, quoteOf } from '../helpers/shop-fixtures';

const ORDER_ID = '3f2a9c1b-0000-4000-8000-000000000001';

const group = async () => within(await screen.findByRole('group', { name: 'Currency' }));
const pressed = async (name: string) => (await group()).getByRole('button', { name });

describe('the currency switch in the header', () => {
  it('shows the current currency as pressed and the other one as an offer', async () => {
    mockApi({ user: CUSTOMER });
    renderAt('/');
    expect(await pressed('Pounds (GBP)')).toHaveAttribute('aria-pressed', 'true');
    expect(await pressed('Euros (EUR)')).toHaveAttribute('aria-pressed', 'false');
  });

  it('asks first, saves the currency, and re-quotes the cart', async () => {
    putInCart({ productId: TABLE, quantity: 2 });
    let user: SessionUser = CUSTOMER;
    const requests = mockApi({
      routes: {
        'GET /auth/me': () => ok({ user }),
        'GET /products?country=GB': ok(productListOf('GB')),
        'POST /orders/quote': ok(quoteOf(2)),
        'PATCH /account': (request) => {
          user = { ...CUSTOMER, ...(request.body as object) } as SessionUser;
          return ok({ account: { ...PROFILE, orderCurrency: 'EUR' } });
        },
      },
    });
    renderAt('/cart');
    await screen.findAllByText('£51.60');
    const quotesBefore = requests.filter((r) => r.path === '/orders/quote').length;

    fireEvent.click(await pressed('Euros (EUR)'));
    const dialog = await screen.findByRole('alertdialog', { name: 'Shop in euros?' });
    expect(dialog).toHaveTextContent('Your next orders will be in euros');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    // Not destructive, so the confirm button is the navy one.
    const confirm = within(dialog).getByRole('button', { name: 'Switch to euros' });
    expect(confirm).toHaveAttribute('data-variant', 'default');
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false);

    fireEvent.click(confirm);
    expect(
      await screen.findByText('Your next orders will be in euros', { selector: '[data-title]' }),
    ).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({
      path: '/account',
      body: { orderCurrency: 'EUR' },
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await pressed('Euros (EUR)')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() =>
      expect(requests.filter((r) => r.path === '/orders/quote').length).toBeGreaterThan(
        quotesBefore,
      ),
    );
  });

  it('changes nothing when the confirm is cancelled', async () => {
    const requests = mockApi({ user: CUSTOMER });
    renderAt('/');
    fireEvent.click(await pressed('Euros (EUR)'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false);
    expect(await pressed('Pounds (GBP)')).toHaveAttribute('aria-pressed', 'true');
  });

  it('refuses with the Settings message and a way to the pending order', async () => {
    const refused = problem(409, 'CUSTOMER_HAS_PENDING_ORDER', 'You have a pending order.');
    mockApi({
      user: CUSTOMER,
      routes: {
        'PATCH /account': { ...refused, body: { ...refused.body, pendingOrderId: ORDER_ID } },
        [`GET /orders/${ORDER_ID}`]: { pending: true },
      },
    });
    const router = renderAt('/');
    fireEvent.click(await pressed('Euros (EUR)'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Switch to euros' }));

    expect(await screen.findByText(/You have an order waiting for payment/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await pressed('Pounds (GBP)')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'View order' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/orders/${ORDER_ID}`));
  });

  it('shows on the open Settings form, which keeps the name being typed and does not offer to undo it', async () => {
    let user: SessionUser = CUSTOMER;
    let saved = PROFILE;
    const requests = mockApi({
      routes: {
        'GET /auth/me': () => ok({ user }),
        'GET /account': () => ok({ account: saved }),
        'PATCH /account': (request) => {
          const body = request.body as Partial<AccountProfile>;
          saved = { ...saved, ...body };
          user = { ...CUSTOMER, ...body } as SessionUser;
          return ok({ account: saved });
        },
      },
    });
    renderAt('/account/settings');
    const name = await screen.findByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Grace Hopper' } });

    fireEvent.click(await pressed('Euros (EUR)'));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Switch to euros' }));

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('Euro'),
    );
    expect(screen.getByLabelText('Name')).toHaveValue('Grace Hopper');
    expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument();

    // Saving the name must not send the old currency back.
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(requests.filter((r) => r.method === 'PATCH')).toHaveLength(2));
    expect(requests.filter((r) => r.method === 'PATCH')[1]?.body).toEqual({ name: 'Grace Hopper' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled(),
    );
    expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('Euro');
  });

  it('leaves Save off on an untouched Settings form after the switch', async () => {
    let user: SessionUser = CUSTOMER;
    let saved = PROFILE;
    mockApi({
      routes: {
        'GET /auth/me': () => ok({ user }),
        'GET /account': () => ok({ account: saved }),
        'PATCH /account': (request) => {
          const body = request.body as Partial<AccountProfile>;
          saved = { ...saved, ...body };
          user = { ...CUSTOMER, ...body } as SessionUser;
          return ok({ account: saved });
        },
      },
    });
    renderAt('/account/settings');
    await screen.findByLabelText('Name');
    fireEvent.click(await pressed('Euros (EUR)'));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Switch to euros',
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('Euro'),
    );
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText('Nothing to save.')).toBeInTheDocument();
  });

  it('is not shown to a guest, who keeps the region picker', async () => {
    mockApi();
    renderAt('/');
    expect(
      await screen.findByRole('button', { name: /Region: United Kingdom/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Currency' })).not.toBeInTheDocument();
  });

  it('is not shown to an admin', async () => {
    mockApi({ user: { kind: 'admin', id: 'a1', name: 'Seed Admin', email: 'a@example.com' } });
    renderAt('/');
    await screen.findByRole('button', { name: /Account menu/ });
    expect(screen.queryByRole('group', { name: 'Currency' })).not.toBeInTheDocument();
  });
});
