import { createElement } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/shared/api';
import { AreaErrorBoundary, RootErrorBoundary } from '@/app/routes/route-error';
import { ADMIN, EMPTY_DASHBOARD, SUPPORT_EMAIL, mockApi, renderAt } from '../helpers/api';

const broken = vi.hoisted(() => ({ pages: new Set<string>() }));

function Page({ name, children }: { name: string; children: string }) {
  if (broken.pages.has(name)) throw new Error(`secret detail of ${name}`);
  return createElement('h1', null, children);
}

vi.mock('@/pages/shop/products', () => ({
  ProductsPage: () => createElement(Page, { name: 'shop', children: 'Shop page' }),
}));
vi.mock('@/pages/admin/dashboard', () => ({
  AdminDashboardPage: () => createElement(Page, { name: 'admin', children: 'Admin page' }),
}));
vi.mock('@/pages/auth/login', () => ({
  LoginPage: () => createElement(Page, { name: 'login', children: 'Login page' }),
}));

/** The app mounts the router inside the query client, which the support link reads. */
function renderRouter(router: ReturnType<typeof createMemoryRouter>) {
  render(
    createElement(
      QueryClientProvider,
      { client: createQueryClient() },
      createElement(RouterProvider, { router }),
    ),
  );
}

const errorHeading = () => screen.findByRole('heading', { level: 1, name: 'Something went wrong' });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  broken.pages.clear();
  vi.restoreAllMocks();
});

describe('a page that crashes', () => {
  it('shows the error page inside the shop, keeps the header, and never prints the error', async () => {
    broken.pages.add('shop');
    mockApi();
    renderAt('/');
    expect(await errorHeading()).toBeInTheDocument();
    expect(document.querySelector('[data-layout="storefront"]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
    expect(document.body).not.toHaveTextContent('secret detail');
    expect(
      await within(screen.getByRole('alert')).findByRole('link', {
        name: `Email ${SUPPORT_EMAIL}`,
      }),
    ).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
  });

  it('runs the page again on Try again', async () => {
    broken.pages.add('shop');
    mockApi();
    renderAt('/');
    await errorHeading();
    broken.pages.clear();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Shop page' })).toBeInTheDocument();
  });

  it('shows the error page inside the admin, keeping the navigation', async () => {
    broken.pages.add('admin');
    mockApi({ user: ADMIN, routes: { 'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD } } });
    renderAt('/admin');
    expect(await errorHeading()).toBeInTheDocument();
    expect(document.querySelector('[data-layout="admin"]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Orders' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/admin');
  });

  it('shows the error page on its own where there is no layout', async () => {
    broken.pages.add('login');
    mockApi();
    renderAt('/login');
    expect(await errorHeading()).toBeInTheDocument();
    expect(document.querySelector('[data-layout]')).not.toBeInTheDocument();
  });
});

describe('a route that answers 404', () => {
  it('shows the not found page, not the error page', async () => {
    mockApi();
    const router = createMemoryRouter(
      [
        {
          path: '/',
          ErrorBoundary: RootErrorBoundary,
          children: [
            { index: true, element: createElement('p', null, 'Home') },
            {
              path: 'gone',
              ErrorBoundary: AreaErrorBoundary,
              loader: () => {
                throw new Response(null, { status: 404 });
              },
              element: createElement('p', null, 'Never shown'),
            },
          ],
        },
      ],
      { initialEntries: ['/gone'] },
    );
    renderRouter(router);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });
});

describe('Try again', () => {
  it('keeps the state the page was opened with, such as the reorder handoff', async () => {
    mockApi();
    let failing = true;
    const router = createMemoryRouter(
      [
        {
          path: '/',
          ErrorBoundary: RootErrorBoundary,
          children: [
            {
              path: 'checkout',
              ErrorBoundary: AreaErrorBoundary,
              Component: () => {
                if (failing) throw new Error('secret detail');
                return createElement('p', null, 'Checkout');
              },
            },
          ],
        },
      ],
      { initialEntries: [{ pathname: '/checkout', state: { reorder: 'handoff' } }] },
    );
    renderRouter(router);
    await errorHeading();
    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Checkout')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ reorder: 'handoff' });
  });
});
