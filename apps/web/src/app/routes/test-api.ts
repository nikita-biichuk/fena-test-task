import { createElement } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { RouterProvider } from 'react-router/dom';
import { vi } from 'vitest';
import type { SessionUser } from '@fena-test-task/shared';
import { createQueryClient } from '@/shared/api';
import { createTestRouter } from './router';

/** A canned answer of the fake API: a status, a JSON body and optional headers. */
export interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** The request fails before any answer, like a dropped connection. */
  networkError?: boolean;
}

/** One request the web app made to the fake API. */
export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

type Handler = FakeResponse | ((request: RecordedRequest) => FakeResponse);

/**
 * Replaces `fetch` with a fake API for a test. `routes` maps `"METHOD /path"` (without `/api`) to
 * an answer (a key ending in `*` matches by prefix, such as `GET /admin/orders?*`). The logged in user is what `GET /auth/me` returns. Returns the list of requests made.
 */
export function mockApi(
  options: { user?: SessionUser | null; routes?: Record<string, Handler> } = {},
): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  const state = { user: options.user ?? null };
  const routes: Record<string, Handler> = {
    'GET /auth/me': () => ({ body: { user: state.user } }),
    'DELETE /auth/session': () => {
      state.user = null;
      return { status: 204 };
    },
    ...options.routes,
  };

  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init?: RequestInit) => {
      const request: RecordedRequest = {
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
      requests.push(request);
      const requested = `${request.method} ${request.path}`;
      // An exact key wins; a key ending in `*` matches every request that starts with the text before it.
      const handler =
        routes[requested] ??
        Object.entries(routes).find(
          ([key]) => key.endsWith('*') && requested.startsWith(key.slice(0, -1)),
        )?.[1];
      if (!handler)
        return Promise.reject(new Error(`Unexpected request ${request.method} ${request.path}`));
      const answer = typeof handler === 'function' ? handler(request) : handler;
      if (answer.networkError) return Promise.reject(new TypeError('Failed to fetch'));
      const status = answer.status ?? 200;
      const isProblem = status >= 400;
      return Promise.resolve(
        new Response(status === 204 ? null : JSON.stringify(answer.body ?? {}), {
          status,
          headers: {
            'Content-Type': isProblem ? 'application/problem+json' : 'application/json',
            ...answer.headers,
          },
        }),
      );
    }),
  );
  return requests;
}

/** A problem details body as the API sends it. */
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

export const CUSTOMER: SessionUser = {
  kind: 'customer',
  id: 'c1',
  name: 'Grace Thompson',
  email: 'seed-customer-gb@example.com',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
};

export const ADMIN: SessionUser = {
  kind: 'admin',
  id: 'a1',
  name: 'Seed Admin',
  email: 'seed-admin@example.com',
};

/** The admin dashboard asks for its numbers; an empty shop is enough for the route tests. */
export const EMPTY_DASHBOARD = {
  range: '7d',
  ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
  conversion: { paid: 0, expired: 0, rate: null },
  refundRate: { refunded: 0, paid: 0, rate: null },
  failedEmails: 0,
  revenue: [],
};

/**
 * Renders the app at `path` with a memory router and returns the router, so a test can read the
 * location. Pass a `queryClient` to look at or seed the cache.
 */
export function renderAt(path: string, queryClient: QueryClient = createQueryClient()) {
  const router = createTestRouter(queryClient, [path]);
  render(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(RouterProvider, { router }),
    ),
  );
  return router;
}
