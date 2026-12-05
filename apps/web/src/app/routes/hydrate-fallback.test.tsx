import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN, CUSTOMER, mockApi, renderAt } from './test-api';

// React Router warns about a missing fallback once per module instance, so this file keeps to
// first visits of the guarded areas and nothing else. The warning key is global: a case that
// warns fails itself and hides the warning from the cases after it, so read failures top down.
describe('the first visit of a guarded page', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['/account/info', CUSTOMER, 'Account info'],
    ['/admin', ADMIN, 'Dashboard'],
  ])('shows no React Router HydrateFallback warning on %s', async (path, user, title) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockApi({ user, routes: { 'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD } } });
    renderAt(path);
    await screen.findByRole('heading', { level: 1, name: title });
    expect(warn.mock.calls.flat().join(' ')).not.toContain('HydrateFallback');
  });
});

const EMPTY_DASHBOARD = {
  range: '7d',
  ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
  conversion: { paid: 0, expired: 0, rate: null },
  refundRate: { refunded: 0, paid: 0, rate: null },
  failedEmails: 0,
  revenue: [],
};
