import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AccountProfile, SessionUser } from '@fena-test-task/shared';
import { PROFILE, profileRoute } from '../helpers/account-fixtures';
import { CUSTOMER, SUPPORT_EMAIL, mockApi, ok, problem, renderAt } from '../helpers/api';
import { chooseOption } from '../helpers/controls';

type Routes = NonNullable<NonNullable<Parameters<typeof mockApi>[0]>['routes']>;

const ORDER_ID = '3f2a9c1b-0000-4000-8000-000000000001';

/** A 409 with the order that blocks the change, as the server sends it. */
const pendingOrderProblem = () => {
  const refused = problem(409, 'CUSTOMER_HAS_PENDING_ORDER', 'You have a pending order.');
  return { ...refused, body: { ...refused.body, pendingOrderId: ORDER_ID } };
};

const saveButton = () => screen.getByRole('button', { name: 'Save changes' });

async function openSettings(routes: Routes = {}) {
  const requests = mockApi({
    user: CUSTOMER,
    routes: { 'GET /account': profileRoute(), ...routes },
  });
  const router = renderAt('/account/settings');
  await screen.findByRole('heading', { level: 1, name: 'Settings' });
  await screen.findByLabelText('Name');
  return { requests, router };
}

describe('Settings', () => {
  it('shows the details, with the email read only and a note on how to change it', async () => {
    await openSettings();
    expect(screen.getByLabelText('Name')).toHaveValue('Grace Thompson');
    const email = screen.getByLabelText('Email');
    expect(email).toHaveValue('seed-customer-gb@example.com');
    expect(email).toHaveAttribute('readonly');
    expect(screen.getByText('Your email cannot be changed here.')).toBeInTheDocument();
    const note = screen.getByText('Your email cannot be changed here.')
      .parentElement as HTMLElement;
    expect(
      await within(note).findByRole('link', { name: `Email ${SUPPORT_EMAIL}` }),
    ).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
    expect(screen.getByRole('combobox', { name: 'Delivery country' })).toHaveTextContent(
      'United Kingdom',
    );
    expect(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('Pound sterling');
  });

  it('keeps Save off until something changes, then saves only what changed and says so', async () => {
    let saved: AccountProfile = PROFILE;
    const { requests } = await openSettings({
      'PATCH /account': (request) => {
        saved = { ...saved, ...(request.body as Partial<AccountProfile>) };
        return ok({ account: saved });
      },
    });
    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace Hopper' } });
    expect(saveButton()).toBeEnabled();
    fireEvent.click(saveButton());

    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({
      path: '/account',
      body: { name: 'Grace Hopper' },
    });
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(screen.getByLabelText('Name')).toHaveValue('Grace Hopper');
  });

  it('sends the country and currency together, and updates the session', async () => {
    let user: SessionUser = CUSTOMER;
    const { requests } = await openSettings({
      'GET /auth/me': () => ok({ user }),
      'PATCH /account': (request) => {
        const body = request.body as Partial<AccountProfile>;
        user = { ...CUSTOMER, ...body } as SessionUser;
        return ok({ account: { ...PROFILE, ...body } });
      },
    });
    await chooseOption('Delivery country', 'Ireland');
    await chooseOption('Currency', /Euro/);
    fireEvent.click(saveButton());

    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'PATCH')?.body).toEqual({
      deliveryCountry: 'IE',
      orderCurrency: 'EUR',
    });
    // The header reads the session again, so the shop follows the new currency.
    await waitFor(() =>
      expect(requests.filter((r) => r.path === '/auth/me').length).toBeGreaterThan(1),
    );
  });

  it('refuses a blank name before sending anything', async () => {
    const { requests } = await openSettings();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText('Enter your name.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false);
  });

  it('shows the 409 as a clear message that links to the pending order', async () => {
    await openSettings({ 'PATCH /account': pendingOrderProblem() });
    await chooseOption('Currency', /Euro/);
    fireEvent.click(saveButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You have an order waiting for payment');
    expect(within(alert).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/orders/${ORDER_ID}`,
    );
    expect(screen.queryByText('Settings saved')).not.toBeInTheDocument();
  });

  it('says a failure that has no field in a toast', async () => {
    await openSettings({ 'PATCH /account': { networkError: true } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Grace H' } });
    fireEvent.click(saveButton());
    expect(await screen.findByText(/We could not reach the server/)).toBeInTheDocument();
  });

  it('has one main button, and the danger zone is outlined', async () => {
    await openSettings();
    const solid = [...document.querySelectorAll('[data-variant="default"]')].map((button) =>
      button.textContent?.trim(),
    );
    expect(solid).toEqual(['Save changes']);
    expect(screen.getByRole('button', { name: 'Delete account' })).toHaveAttribute(
      'data-variant',
      'outline',
    );
  });
});

describe('Settings while it loads', () => {
  it('says it could not load, with a retry that reads it again', async () => {
    let broken = true;
    mockApi({
      user: CUSTOMER,
      routes: {
        'GET /account': () => (broken ? problem(500, 'INTERNAL', 'Broke') : profileRoute()),
      },
    });
    renderAt('/account/settings');
    expect(await screen.findByText('We could not load your settings.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Grace Thompson');
  });
});

describe('deleting the account', () => {
  async function openDialog(routes: Routes = {}) {
    const opened = await openSettings(routes);
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete your account?' });
    return { ...opened, dialog };
  }

  it('asks first: Cancel has focus and the confirm button stays off until the email is typed', async () => {
    const { dialog } = await openDialog();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    const confirm = within(dialog).getByRole('button', { name: 'Delete my account' });
    expect(confirm).toHaveAttribute('data-variant', 'destructive');
    expect(confirm).toBeDisabled();

    const field = within(dialog).getByLabelText(/Type seed-customer-gb@example.com to confirm/);
    fireEvent.change(field, { target: { value: 'someone@else.test' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(field, { target: { value: ' Seed-Customer-GB@example.com ' } });
    expect(confirm).toBeEnabled();
  });

  it('deletes with the typed email, forgets the customer and lands on the shop with a toast', async () => {
    let user: SessionUser | null = CUSTOMER;
    const { requests, router, dialog } = await openDialog({
      // The real server clears the cookie, so the next read of the session is a visitor.
      'GET /auth/me': () => ok({ user }),
      'DELETE /account': () => {
        user = null;
        return { status: 204 };
      },
      'GET /products*': ok({
        country: 'GB',
        currency: 'GBP',
        vatRatePercent: 20,
        maxQuantityPerLine: 99,
        products: [],
      }),
    });
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), {
      target: { value: 'seed-customer-gb@example.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete my account' }));

    expect(await screen.findByText('Your account was deleted')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'DELETE')).toMatchObject({
      path: '/account',
      body: { email: 'seed-customer-gb@example.com' },
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows the 422 when the server does not accept the email', async () => {
    const { dialog } = await openDialog({
      'DELETE /account': problem(422, 'ACCOUNT_EMAIL_MISMATCH', 'Email does not match.'),
    });
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), {
      target: { value: 'seed-customer-gb@example.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete my account' }));
    expect(
      await within(dialog).findByText(
        'That is not the email of this account. Check it and try again.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the pending order refusal with a link to the order', async () => {
    const { dialog } = await openDialog({ 'DELETE /account': pendingOrderProblem() });
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), {
      target: { value: 'seed-customer-gb@example.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete my account' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('You have an order waiting for payment');
    expect(within(alert).getByRole('link', { name: 'Open order 3F2A9C1B' })).toHaveAttribute(
      'href',
      `/orders/${ORDER_ID}`,
    );
  });

  it('shows the open refund refusal with a link to the refunds', async () => {
    const { dialog } = await openDialog({
      'DELETE /account': problem(409, 'CUSTOMER_HAS_OPEN_REFUND', 'A refund is open.'),
    });
    fireEvent.change(within(dialog).getByLabelText(/to confirm/), {
      target: { value: 'seed-customer-gb@example.com' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete my account' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('A refund of yours is still open.');
    expect(within(alert).getByRole('link', { name: 'See my refunds' })).toHaveAttribute(
      'href',
      '/account/refunds',
    );
  });

  it('cancels without sending anything', async () => {
    const { requests, dialog } = await openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(requests.some((r) => r.method === 'DELETE')).toBe(false);
  });
});
