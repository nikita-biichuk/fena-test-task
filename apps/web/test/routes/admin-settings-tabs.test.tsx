import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS } from '@fena-test-task/shared';
import { ADMIN, mockApi, ok, renderAt } from '../helpers/api';
import { openTab } from '../helpers/controls';
import { settingsOf } from '../helpers/fixtures';

const panelOf = (name: string) => screen.getByRole('tabpanel', { name });

// React applies a router change in a transition, so the URL is ahead of the screen until it commits.
const tabOpens = (name: string | RegExp) =>
  waitFor(() => expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true'));

describe('admin settings tabs', () => {
  it('groups the settings by topic and opens the first tab', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    const tabs = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs).toEqual(['Orders', 'Tax', 'Refunds', 'Email']);
    expect(screen.getByRole('tab', { name: 'Orders' })).toHaveAttribute('aria-selected', 'true');
    expect(within(panelOf('Orders')).getByLabelText(/Minutes to pay/)).toBeInTheDocument();
    expect(within(panelOf('Orders')).getByLabelText(/Units per line/)).toBeInTheDocument();
    expect(panelOf('Tax')).toHaveAttribute('data-state', 'inactive');
    expect(panelOf('Orders')).toHaveAttribute('data-state', 'active');
  });

  it('puts each setting in its topic, with whether it reaches orders already placed', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    expect(within(panelOf('Orders')).getByText('New orders only')).toBeInTheDocument();
    expect(within(panelOf('Orders')).getByText('Applies right away')).toBeInTheDocument();
    const tax = within(panelOf('Tax'));
    expect(tax.getByLabelText(/United Kingdom VAT/)).toBeInTheDocument();
    expect(tax.getByLabelText(/Ireland VAT/)).toBeInTheDocument();
    expect(tax.getByText('New orders only')).toBeInTheDocument();
    const refunds = within(panelOf('Refunds'));
    expect(refunds.getByLabelText(/Days after payment/)).toBeInTheDocument();
    expect(refunds.getByText('Applies right away')).toBeInTheDocument();
    const email = within(panelOf('Email'));
    expect(email.getByLabelText(/Failure rate/)).toBeInTheDocument();
  });

  it('keeps the open tab in the URL, so Back and a reload come back to it', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    const router = renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    openTab('Tax');
    await tabOpens('Tax');
    expect(router.state.location.search).toBe('?tab=tax');
    expect(panelOf('Tax')).toHaveAttribute('data-state', 'active');
    expect(panelOf('Orders')).toHaveAttribute('data-state', 'inactive');

    openTab('Orders');
    await tabOpens('Orders');
    expect(router.state.location.search).toBe('');

    await router.navigate(-1);
    await tabOpens('Tax');
  });

  it('opens the tab named in the URL, and the first for a name it does not know', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings?tab=email');
    await screen.findByLabelText(/Failure rate/);
    expect(screen.getByRole('tab', { name: 'Email' })).toHaveAttribute('aria-selected', 'true');
    expect(panelOf('Email')).toHaveAttribute('data-state', 'active');
  });

  it('falls back to the first tab for an unknown name', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings?tab=nonsense');
    await screen.findByLabelText(/Minutes to pay/);
    expect(screen.getByRole('tab', { name: 'Orders' })).toHaveAttribute('aria-selected', 'true');
  });

  it('marks a tab with unsaved changes, also when it is closed, and clears it on discard', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    fireEvent.change(await screen.findByLabelText(/Minutes to pay/), { target: { value: '25' } });
    expect(screen.getByRole('tab', { name: 'Orders (unsaved changes)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tax' })).toBeInTheDocument();

    openTab('Refunds');
    fireEvent.change(screen.getByLabelText(/Days after payment/), { target: { value: '7' } });
    expect(screen.getByRole('tab', { name: 'Orders (unsaved changes)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Refunds (unsaved changes)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Orders',
      'Tax',
      'Refunds',
      'Email',
    ]);
  });

  it('saves the changes of every tab with the one Save button, and the marker goes', async () => {
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/settings': ok(settingsOf()),
        'PATCH /admin/settings': () =>
          ok(settingsOf({ ...SETTING_DEFAULTS, orderExpiryMinutes: 25, refundWindowDays: 7 })),
      },
    });
    const router = renderAt('/admin/settings');
    fireEvent.change(await screen.findByLabelText(/Minutes to pay/), { target: { value: '25' } });
    openTab(/^Refunds/);
    await tabOpens('Refunds');
    expect(router.state.location.search).toBe('?tab=refunds');
    fireEvent.change(screen.getByLabelText(/Days after payment/), { target: { value: '7' } });
    expect(screen.getAllByRole('button', { name: 'Save changes' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
        orderExpiryMinutes: 25,
        refundWindowDays: 7,
      }),
    );
    await waitFor(() => expect(screen.getByLabelText(/Days after payment/)).toHaveValue(7));
    await waitFor(() => expect(screen.queryByRole('tab', { name: /unsaved changes/ })).toBeNull());
    expect(screen.getByRole('tab', { name: 'Refunds' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the first tab that has an error when saving fails, and marks it', async () => {
    const requests = mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    openTab('Email');
    await tabOpens('Email');
    fireEvent.change(screen.getByLabelText(/Failure rate/), { target: { value: '1.5' } });
    openTab('Orders');
    await tabOpens('Orders');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await tabOpens(/^Email/);
    expect(screen.getByRole('tab', { name: 'Email (has errors)' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Failure rate/)).toBeInvalid();
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
  });

  it('moves between tabs with the arrow keys', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    const router = renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    const orders = screen.getByRole('tab', { name: 'Orders' });
    orders.focus();
    fireEvent.keyDown(orders, { key: 'ArrowRight' });
    await tabOpens('Tax');
    expect(router.state.location.search).toBe('?tab=tax');
    expect(screen.getByRole('tab', { name: 'Tax' })).toHaveFocus();
  });

  it('replaces the history entry on arrow keys, and pushes one on a click', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    const router = renderAt('/admin/settings');
    await screen.findByLabelText(/Minutes to pay/);
    const orders = screen.getByRole('tab', { name: 'Orders' });
    orders.focus();
    fireEvent.keyDown(orders, { key: 'ArrowRight' });
    await tabOpens('Tax');
    expect(router.state.location.search).toBe('?tab=tax');
    expect(router.state.historyAction).toBe('REPLACE');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Tax' }), { key: 'ArrowRight' });
    await tabOpens('Refunds');
    expect(router.state.location.search).toBe('?tab=refunds');
    expect(router.state.historyAction).toBe('REPLACE');

    openTab('Orders');
    await waitFor(() => expect(router.state.historyAction).toBe('PUSH'));
  });

  it('edits the support address on the Email tab and sends it alone, trimmed', async () => {
    let support = SETTING_DEFAULTS.supportEmail;
    const requests = mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/settings': () => ok(settingsOf({ ...SETTING_DEFAULTS, supportEmail: support })),
        'PATCH /admin/settings': (request) => {
          support = (request.body as { supportEmail: string }).supportEmail;
          return ok(settingsOf({ ...SETTING_DEFAULTS, supportEmail: support }));
        },
      },
    });
    renderAt('/admin/settings?tab=email');
    const field = await screen.findByLabelText('Support email address');
    expect(field).toHaveValue(SETTING_DEFAULTS.supportEmail);
    expect(field).toHaveAttribute('type', 'email');
    fireEvent.change(field, { target: { value: ' help@shop.example ' } });
    expect(screen.getByRole('tab', { name: 'Email (unsaved changes)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(requests.find((request) => request.method === 'PATCH')?.body).toEqual({
        supportEmail: 'help@shop.example',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('tab', { name: /unsaved changes/ })).toBeNull());
  });

  it('refuses an address that is not an email on its field, in the Email tab, and sends nothing', async () => {
    const requests = mockApi({ user: ADMIN, routes: { 'GET /admin/settings': ok(settingsOf()) } });
    renderAt('/admin/settings?tab=email');
    const field = await screen.findByLabelText('Support email address');
    fireEvent.change(field, { target: { value: 'support' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('tab', { name: 'Email (has errors)' })).toBeInTheDocument();
    expect(field).toBeInvalid();
    expect(requests.some((request) => request.method === 'PATCH')).toBe(false);
  });
});
