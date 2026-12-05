import { createElement } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RouterProvider } from 'react-router/dom';
import { vi } from 'vitest';
import type { SessionUser } from '@fena-test-task/shared';
import { createQueryClient } from '@/shared/api';
import { createTestRouter } from './router';

export interface FakeResponse {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  networkError?: boolean;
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
      return Promise.resolve(toResponse(answer));
    }),
  );
  return requests;
}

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

export const EMPTY_DASHBOARD = {
  range: '7d',
  ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
  conversion: { paid: 0, expired: 0, rate: null },
  refundRate: { refunded: 0, paid: 0, rate: null },
  failedEmails: 0,
  revenue: [],
};

/** Renders the app at a path and returns the router. */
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

/** Opens a shadcn Select by its label and picks an option by its name, like a person would. */
export async function chooseOption(
  label: string | RegExp,
  option: string | RegExp,
  scope: HTMLElement = document.body,
) {
  fireEvent.keyDown(within(scope).getByRole('combobox', { name: label }), { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name: option }));
}

/** Opens a date picker by its label, pages the calendar to the month of `iso` and clicks its day. */
export async function pickDate(label: string, iso: string, scope: HTMLElement = document.body) {
  fireEvent.click(within(scope).getByLabelText(label));
  const calendar = await waitFor(() => {
    const found = document.body.querySelector<HTMLElement>('[data-slot="calendar"]');
    if (!found) throw new Error('The calendar is not open');
    return found;
  });
  const target = new Date(`${iso.slice(0, 7)}-01T00:00:00`);
  for (let step = 0; step < 60; step++) {
    const day = calendar.querySelector(`[data-day="${iso}"]:not([data-outside])`);
    if (day) {
      fireEvent.click(within(day as HTMLElement).getByRole('button'));
      return;
    }
    const shown = new Date(`1 ${within(calendar).getByRole('status').textContent}`);
    fireEvent.click(
      within(calendar).getByRole('button', {
        name: target > shown ? 'Go to the Next Month' : 'Go to the Previous Month',
      }),
    );
  }
  throw new Error(`${iso} is not in reach of the calendar`);
}

/** Today as `YYYY-MM-DD` in the local zone, the day a calendar marks as today. */
export function todayIso(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
