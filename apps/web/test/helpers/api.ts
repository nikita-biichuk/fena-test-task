import { createElement } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, within } from '@testing-library/react';
import { RouterProvider } from 'react-router/dom';
import { expect, vi } from 'vitest';
import { SETTING_DEFAULTS, type DashboardResponse, type SessionUser } from '@fena-test-task/shared';
import { createQueryClient } from '@/shared/api';
import { Toaster } from '@/shared/ui/sonner';
import { createTestRouter } from '@/app/routes/router';

export interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  networkError?: boolean;
  /** The request never gets an answer, so a screen stays in its loading state. */
  pending?: boolean;
}

export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

type Handler = FakeResponse | ((request: RecordedRequest) => FakeResponse);

function recordOf(input: string, init?: RequestInit): RecordedRequest {
  return {
    method: init?.method ?? 'GET',
    path: input.replace(/^\/api/, ''),
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
    headers: Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(([name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    ),
  };
}

// An exact key wins; a key ending in `*` matches every request that starts with the text before it.
function findHandler(routes: Record<string, Handler>, requested: string): Handler | undefined {
  return (
    routes[requested] ??
    Object.entries(routes).find(
      ([key]) => key.endsWith('*') && requested.startsWith(key.slice(0, -1)),
    )?.[1]
  );
}

function toResponse(answer: FakeResponse): Response {
  const status = answer.status ?? 200;
  return new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), {
    status,
    headers: {
      'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json',
      ...answer.headers,
    },
  });
}

/** Fakes `fetch` from `"METHOD /path"` keys (a trailing `*` is a prefix); returns the requests. */
export function mockApi(
  options: { user?: SessionUser | null; routes?: Record<string, Handler> } = {},
): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  const state = { user: options.user ?? null };
  const routes: Record<string, Handler> = {
    'GET /auth/me': () => ({ body: { user: state.user } }),
    'GET /config': () => ({
      body: {
        supportEmail: SUPPORT_EMAIL,
        orderExpiryMinutes: SETTING_DEFAULTS.orderExpiryMinutes,
      },
    }),
    'GET /admin/tickets/counts': { body: { open: 0 } },
    'DELETE /auth/session': () => {
      state.user = null;
      return { status: 204 };
    },
    ...options.routes,
  };

  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init?: RequestInit) => {
      const request = recordOf(input, init);
      requests.push(request);
      const handler = findHandler(routes, `${request.method} ${request.path}`);
      if (!handler)
        return Promise.reject(new Error(`Unexpected request ${request.method} ${request.path}`));
      const answer = typeof handler === 'function' ? handler(request) : handler;
      if (answer.networkError) return Promise.reject(new TypeError('Failed to fetch'));
      if (answer.pending) return new Promise<Response>(() => {});
      return Promise.resolve(toResponse(answer));
    }),
  );
  return requests;
}

/** A 200 answer with this body. */
export const ok = (body: unknown): FakeResponse => ({ body });

/** An RFC 9457 problem answer with a stable `code`. */
export function problem(status: number, code: string, detail: string) {
  return {
    status,
    body: {
      type: `urn:fena-test-task:problem:${code.toLowerCase()}`,
      title: 'Error',
      status,
      detail,
      code,
    },
  };
}

/** The support address the fake API answers with. */
export const SUPPORT_EMAIL = SETTING_DEFAULTS.supportEmail;

/** Asserts the support `mailto:` link is in `scope`, once it has loaded. */
export async function expectSupportLink(scope: HTMLElement = document.body) {
  expect(
    await within(scope).findByRole('link', { name: `Email ${SUPPORT_EMAIL}` }),
  ).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
}

/** A logged in customer. */
export const CUSTOMER: SessionUser = {
  kind: 'customer',
  id: 'c1',
  name: 'Grace Thompson',
  email: 'seed-customer-gb@example.com',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
};

/** A logged in admin. */
export const ADMIN: SessionUser = {
  kind: 'admin',
  id: 'a1',
  name: 'Seed Admin',
  email: 'seed-admin@example.com',
};

/** A dashboard answer with nothing in it. */
export const EMPTY_DASHBOARD = {
  range: '7d',
  ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
  conversion: { paid: 0, expired: 0, rate: null },
  refundRate: { refunded: 0, paid: 0, rate: null },
  failedEmails: 0,
  revenue: [],
} satisfies DashboardResponse;

/** Renders the app at a path and returns the router. */
export function renderAt(path: string, queryClient: QueryClient = createQueryClient()) {
  const router = createTestRouter(queryClient, [path]);
  render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(RouterProvider, { router }),
      createElement(Toaster),
    ),
  );
  return router;
}
