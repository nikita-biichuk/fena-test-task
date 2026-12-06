import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { profileRoute } from '../helpers/account-fixtures';
import { ADMIN, CUSTOMER, EMPTY_DASHBOARD, mockApi, renderAt } from '../helpers/api';

// React Router warns about a missing fallback once per module instance, so this file keeps to
// first visits of the guarded areas and nothing else. The warning key is global: a case that
// warns fails itself and hides the warning from the cases after it, so read failures top down.
describe('the first visit of a guarded page', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['/account/settings', CUSTOMER, 'Settings'],
    ['/admin', ADMIN, 'Dashboard'],
  ])('shows no React Router HydrateFallback warning on %s', async (path, user, title) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockApi({
      user,
      routes: {
        'GET /admin/dashboard?*': { body: EMPTY_DASHBOARD },
        'GET /account': profileRoute(),
      },
    });
    renderAt(path);
    await screen.findByRole('heading', { level: 1, name: title });
    expect(warn.mock.calls.flat().join(' ')).not.toContain('HydrateFallback');
  });
});
