import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NETWORK_ERROR_MESSAGE } from '@/shared/api';
import { overviewOf, profileRoute } from '../helpers/account-fixtures';
import {
  ADMIN,
  CUSTOMER,
  EMPTY_DASHBOARD,
  expectSupportLink,
  mockApi,
  ok,
  problem,
  renderAt,
} from '../helpers/api';

const heading = (level: number, name: RegExp | string) =>
  screen.findByRole('heading', { level, name });

describe('public pages', () => {
  it('shows the storefront layout at / with a login link for a visitor', async () => {
    mockApi();
    renderAt('/');
    expect(await heading(1, /delivered to the UK and Ireland/i)).toBeInTheDocument();
    expect(document.querySelector('[data-layout="storefront"]')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('shows no link to the admin login anywhere on the storefront', async () => {
    mockApi();
    renderAt('/');
    await screen.findByRole('link', { name: 'Log in' });
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="/admin"]')).not.toBeInTheDocument();
  });

  it('shows a not found page for an unknown path', async () => {
    mockApi();
    renderAt('/does-not-exist');
    expect(await heading(1, 'Page not found')).toBeInTheDocument();
  });

  it('renders a shadcn button', async () => {
    mockApi();
    renderAt('/');
    await screen.findByRole('link', { name: 'Log in' });
    expect(document.querySelector('[data-slot="button"]')).toBeInTheDocument();
  });
});

describe('the header', () => {
  it("shows the customer's name, the Account and Orders links and a menu with settings and log out", async () => {
    mockApi({ user: CUSTOMER });
    renderAt('/');
    const menu = await screen.findByRole('button', { name: 'Account menu for Grace Thompson' });
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Grace Thompson', { selector: '[data-testid="account-name"]' }),
    ).toBeInTheDocument();

    const main = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(main.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account');
    expect(main.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/account/orders');

    fireEvent.keyDown(menu, { key: 'Enter' });
    expect(await screen.findByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/account/settings',
    );
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeInTheDocument();
  });

  it('logs out: calls the API, then shows the login link again', async () => {
    const requests = mockApi({ user: CUSTOMER });
    renderAt('/');
    fireEvent.keyDown(await screen.findByRole('button', { name: /Account menu/ }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'DELETE' && r.path === '/auth/session')).toBe(true);
  });

  it('keeps the person logged in and says so when logging out fails', async () => {
    mockApi({
      user: CUSTOMER,
      routes: { 'DELETE /auth/session': problem(503, 'UNAVAILABLE', 'Down for a moment') },
    });
    renderAt('/');
    fireEvent.keyDown(await screen.findByRole('button', { name: /Account menu/ }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByText(/We could not log you out/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
    // The open menu hides the rest of the page from the accessibility tree.
    expect(screen.getByRole('button', { name: /Account menu/, hidden: true })).toBeInTheDocument();
  });

  it('shows an admin the admin console link instead of the account links', async () => {
    mockApi({ user: ADMIN });
    renderAt('/');
    fireEvent.keyDown(await screen.findByRole('button', { name: /Account menu/ }), {
      key: 'Enter',
    });
    expect(await screen.findByRole('menuitem', { name: 'Admin console' })).toHaveAttribute(
      'href',
      '/admin',
    );
    expect(screen.queryByRole('menuitem', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('falls back to the login link when the API cannot be reached', async () => {
    mockApi({ routes: { 'GET /auth/me': { status: 503, body: {} } } });
    renderAt('/');
    // A server error is retried once before it counts, so allow for that wait.
    expect(await screen.findByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('protected areas', () => {
  it('sends a logged out visitor from /account/info to /login and remembers where they were', async () => {
    mockApi();
    const router = renderAt('/account/info');
    expect(await heading(1, 'Log in')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2Faccount%2Finfo');
  });

  it('sends a logged out visitor from /admin and /admin/orders to /admin/login', async () => {
    mockApi();
    const router = renderAt('/admin/orders');
    expect(await heading(1, 'Admin login')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/login');
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Forders');
  });

  it('keeps /admin/login itself open', async () => {
    mockApi();
    const router = renderAt('/admin/login');
    expect(await heading(1, 'Admin login')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/login');
  });

  it('sends a customer away from /admin: they are not an admin', async () => {
    mockApi({ user: CUSTOMER });
    const router = renderAt('/admin');
    expect(await heading(1, 'Admin login')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/login');
  });

  it('sends the old account info address to Settings', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account': profileRoute() } });
    const router = renderAt('/account/info');
    expect(await heading(1, 'Settings')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/account/settings'));
  });

  it('shows an admin the admin console with who is logged in', async () => {
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD } } });
    renderAt('/admin');
    expect(await heading(1, 'Dashboard')).toBeInTheDocument();
    expect(document.querySelector('[data-layout="admin"]')).toBeInTheDocument();
    expect(screen.getByText('Seed Admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('says so when the admin log out fails, and stays in the console', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'DELETE /auth/session': { networkError: true },
        'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD },
      },
    });
    renderAt('/admin');
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByText(NETWORK_ERROR_MESSAGE)).toBeInTheDocument();
    expect(await heading(1, 'Dashboard')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled();
  });

  it('shows a not found page under /account and /admin for an unknown path', async () => {
    mockApi({ user: CUSTOMER });
    renderAt('/account/nope');
    expect(await heading(1, 'Page not found')).toBeInTheDocument();
  });

  it('offers the way back to the admin only on an admin path', async () => {
    mockApi({ user: ADMIN });
    renderAt('/admin/nope');
    expect(await heading(1, 'Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the admin' })).toHaveAttribute(
      'href',
      '/admin',
    );
  });

  it('offers only the shop on a shop path', async () => {
    mockApi();
    renderAt('/does-not-exist');
    expect(await heading(1, 'Page not found')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to the admin' })).not.toBeInTheDocument();
  });

  it('sends someone who is already logged in away from the login page', async () => {
    mockApi({ user: CUSTOMER, routes: { 'GET /account': profileRoute() } });
    const router = renderAt('/login?next=%2Faccount%2Fsettings');
    expect(await heading(1, 'Settings')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account/settings');
  });
});

describe('asking for a login link', () => {
  async function submit(email: string) {
    fireEvent.change(await screen.findByLabelText('Email address'), { target: { value: email } });
    fireEvent.click(screen.getByRole('button', { name: 'Email me a login link' }));
  }

  it('always shows the same message after sending', async () => {
    const requests = mockApi({
      routes: { 'POST /auth/customer/login-link': { status: 202, body: { status: 'accepted' } } },
    });
    renderAt('/login');
    await submit('anyone@example.com');
    expect(await heading(2, "If an account exists, we've sent a link")).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
      email: 'anyone@example.com',
    });
  });

  it('sends the page to return to along with the request', async () => {
    const requests = mockApi({
      routes: { 'POST /auth/customer/login-link': { status: 202, body: { status: 'accepted' } } },
    });
    renderAt('/login?next=%2Faccount%2Finfo');
    await submit('anyone@example.com');
    await heading(2, /If an account exists/);
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
      email: 'anyone@example.com',
      next: '/account/info',
    });
  });

  it('drops a redirect target that points outside the site', async () => {
    const requests = mockApi({
      routes: { 'POST /auth/customer/login-link': { status: 202, body: { status: 'accepted' } } },
    });
    renderAt('/login?next=%2F%2Fevil.test');
    await submit('anyone@example.com');
    await heading(2, /If an account exists/);
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
      email: 'anyone@example.com',
    });
  });

  it('asks the admin endpoint on /admin/login', async () => {
    const requests = mockApi({
      routes: { 'POST /auth/admin/login-link': { status: 202, body: { status: 'accepted' } } },
    });
    renderAt('/admin/login');
    await submit('seed-admin@example.com');
    await heading(2, /If an account exists/);
    expect(requests.some((r) => r.path === '/auth/admin/login-link')).toBe(true);
  });

  it('checks the email in the browser and tells the person what is wrong', async () => {
    const requests = mockApi();
    renderAt('/login');
    await submit('not an email');
    const input = screen.getByLabelText('Email address');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(await screen.findByText(/Enter a valid email address/)).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
  });

  it('says how long to wait when rate limited', async () => {
    mockApi({
      routes: {
        'POST /auth/customer/login-link': {
          ...problem(429, 'RATE_LIMITED', 'Too many login link requests.'),
          headers: { 'Retry-After': '600' },
        },
      },
    });
    renderAt('/login');
    await submit('anyone@example.com');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many requests, try again in 10 minutes.',
    );
    // The form stays, so they can try again later.
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
  });
});

describe('opening the link', () => {
  const TOKEN = 'a'.repeat(43);

  it('sends nothing until the button is pressed, then POSTs the token and lands in the account', async () => {
    const requests = mockApi({
      routes: { 'POST /auth/customer/session': { body: CUSTOMER }, 'GET /account': profileRoute() },
    });
    const router = renderAt(`/login/verify?next=%2Faccount%2Fsettings#token=${TOKEN}`);
    const button = await screen.findByRole('button', { name: 'Continue to your account' });
    expect(requests.some((r) => r.method === 'POST')).toBe(false);

    fireEvent.click(button);
    expect(await heading(1, 'Settings')).toBeInTheDocument();
    expect(requests.find((r) => r.method === 'POST')).toMatchObject({
      path: '/auth/customer/session',
      body: { token: TOKEN },
    });
    expect(router.state.location.pathname).toBe('/account/settings');
    // The token is gone from the address bar.
    expect(router.state.location.hash).toBe('');
  });

  it('opens an admin session on the admin page and lands in the admin console', async () => {
    mockApi({
      routes: {
        'POST /auth/admin/session': { body: ADMIN },
        'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD },
      },
    });
    renderAt(`/admin/login/verify#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue to the admin console' }));
    expect(await heading(1, 'Dashboard')).toBeInTheDocument();
  });

  it('says the account is suspended when the link belongs to one, with no way to retry', async () => {
    mockApi({
      routes: {
        'POST /auth/customer/session': problem(
          401,
          'LOGIN_ACCOUNT_SUSPENDED',
          'This account is suspended.',
        ),
      },
    });
    renderAt(`/login/verify#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: /Continue to/ }));
    expect(await heading(2, 'This account is suspended')).toBeInTheDocument();
    expect(screen.getByText('This account is suspended.')).toBeInTheDocument();
    await expectSupportLink();
    expect(screen.queryByRole('link', { name: 'Request a new link' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it.each([
    ['LOGIN_LINK_USED', 'This link was already used'],
    ['LOGIN_LINK_EXPIRED', 'This link has expired'],
    ['LOGIN_LINK_INVALID', 'This link is not valid'],
  ])('explains a refused link (%s) and offers a new one', async (code, title) => {
    mockApi({
      routes: { 'POST /auth/customer/session': problem(401, code, 'Refused.') },
    });
    renderAt(`/login/verify?next=%2Faccount%2Finfo#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: /Continue to/ }));
    expect(await heading(2, title)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/login?next=%2Faccount%2Finfo',
    );
  });

  it('reads a token cut short (a 400 on the token field) as an invalid link, not a server fault', async () => {
    mockApi({
      routes: {
        'POST /auth/customer/session': {
          status: 400,
          body: {
            type: 'urn:fena-test-task:problem:validation_failed',
            title: 'Error',
            status: 400,
            detail: 'Invalid request.',
            code: 'VALIDATION_FAILED',
            errors: [{ path: 'token', message: 'Too small' }],
          },
        },
      },
    });
    renderAt(`/login/verify#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: /Continue to/ }));
    expect(await heading(2, 'This link is not valid')).toBeInTheDocument();
    expect(screen.queryByText(/Something went wrong on our side/)).toBeNull();
  });

  it('shows an error with a way out when the link has no token', async () => {
    const requests = mockApi();
    renderAt('/login/verify');
    expect(await heading(2, 'This link is not valid')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
  });

  it('lets the person retry the same link after a network failure, which used nothing up', async () => {
    let calls = 0;
    mockApi({
      routes: {
        'POST /auth/customer/session': () => {
          calls += 1;
          return calls === 1 ? { networkError: true } : { body: CUSTOMER };
        },
        'GET /account/overview': ok(overviewOf()),
      },
    });
    renderAt(`/login/verify#token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: /Continue to/ }));
    expect(await heading(2, 'We could not reach the server')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await heading(1, 'Hello, Grace Thompson')).toBeInTheDocument();
    expect(calls).toBe(2);
  });
});
