import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { supportKeys } from '@/entities/support';
import { createQueryClient } from '@/shared/api';
import { profileRoute } from '../helpers/account-fixtures';
import { CUSTOMER, SUPPORT_EMAIL, expectSupportLink, mockApi, ok, renderAt } from '../helpers/api';
import { productListOf } from '../helpers/shop-fixtures';

const EMPTY_SHOP = productListOf('GB', { products: [] });

const supportLink = (scope: HTMLElement = document.body) =>
  within(scope).findByRole('link', { name: `Email ${SUPPORT_EMAIL}` });

describe('the support address in the footer', () => {
  it('says "Need help? Email ..." on a shop page, as a mailto link naming the address', async () => {
    mockApi({
      routes: {
        'GET /products?*': ok(EMPTY_SHOP),
      },
    });
    renderAt('/');
    const footer = await screen.findByRole('contentinfo');
    await expectSupportLink(footer);
    expect(footer).toHaveTextContent(`Need help? Email ${SUPPORT_EMAIL}`);
  });

  it('shows the address an admin set, not a fixed one', async () => {
    mockApi({
      routes: {
        'GET /config': ok({ supportEmail: 'help@elsewhere.example', orderExpiryMinutes: 10 }),
        'GET /products?*': ok(EMPTY_SHOP),
      },
    });
    renderAt('/');
    expect(
      await screen.findByRole('link', { name: 'Email help@elsewhere.example' }),
    ).toHaveAttribute('href', 'mailto:help@elsewhere.example');
  });
});

describe('when the address cannot be loaded', () => {
  it('shows nothing, never a broken link or a bare "Contact support"', async () => {
    mockApi({
      routes: {
        'GET /config': { status: 500 },
        'GET /products?*': ok(EMPTY_SHOP),
      },
    });
    const queryClient = createQueryClient();
    renderAt('/', queryClient);
    const footer = await screen.findByRole('contentinfo');
    await waitFor(() => expect(queryClient.getQueryState(supportKeys.all)?.status).toBe('error'), {
      timeout: 4000,
    });
    expect(footer).not.toHaveTextContent('Need help?');
    // The floating button is named "Contact support"; no text outside it may say it without an address.
    expect(
      screen.queryAllByText(/contact support/i).filter((node) => !node.closest('button')),
    ).toEqual([]);
    expect(screen.queryByRole('link', { name: /^Email / })).toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it('shows nothing of the footer note while it is still loading', async () => {
    mockApi({
      routes: {
        'GET /config': { pending: true },
        'GET /products?*': ok(EMPTY_SHOP),
      },
    });
    renderAt('/');
    const footer = await screen.findByRole('contentinfo');
    expect(footer).not.toHaveTextContent('Need help?');
  });
});

describe('the other places that send a person to support', () => {
  it('names the address on the 404 page', async () => {
    mockApi();
    renderAt('/no-such-page');
    await screen.findByRole('heading', { level: 1, name: 'Page not found' });
    await expectSupportLink(screen.getByRole('main'));
  });

  it('names the address beside the danger zone of the account Settings', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account': profileRoute() } });
    renderAt('/account/settings');
    const zone = (await screen.findByText('Danger zone')).closest('[data-slot="card"]');
    expect(zone).not.toBeNull();
    await expectSupportLink(zone as HTMLElement);
  });

  it('reads the address once for all of them', async () => {
    const requests = mockApi({ user: CUSTOMER, routes: { 'GET /account': profileRoute() } });
    renderAt('/account/settings');
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    await supportLink(await screen.findByRole('contentinfo'));
    expect(await screen.findAllByRole('link', { name: `Email ${SUPPORT_EMAIL}` })).toHaveLength(3);
    expect(requests.filter((request) => request.path === '/config')).toHaveLength(1);
  });
});
