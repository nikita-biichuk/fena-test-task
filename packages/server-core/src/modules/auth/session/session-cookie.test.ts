import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../../../infrastructure/config';
import { SESSION_COOKIE_NAME, setSessionCookie, readCookie } from './session-cookie';

function cookieOptionsFor(
  nodeEnv: AppConfig['nodeEnv'],
  kind: 'customer' | 'admin' = 'customer',
): Record<string, unknown> {
  let options: Record<string, unknown> = {};
  setSessionCookie(
    {
      cookie: (_name, _value, given) => {
        options = given;
      },
      clearCookie: () => undefined,
    },
    { nodeEnv } as AppConfig,
    'id',
    kind,
  );
  return options;
}

describe('setSessionCookie', () => {
  it('is Secure outside development, so a plain http dev server can still log in', () => {
    expect(cookieOptionsFor('development')).toMatchObject({ secure: false, httpOnly: true });
    expect(cookieOptionsFor('test')).toMatchObject({ secure: true, httpOnly: true });
    expect(cookieOptionsFor('production')).toMatchObject({ secure: true, sameSite: 'lax' });
    expect(SESSION_COOKIE_NAME).toBe('fena-test-task-session');
  });

  it('lasts as long as the sliding window of its kind: 7 days for a customer, 12 hours for an admin', () => {
    expect(cookieOptionsFor('test', 'customer')).toMatchObject({ maxAge: 7 * 24 * 3600 * 1000 });
    expect(cookieOptionsFor('test', 'admin')).toMatchObject({ maxAge: 12 * 3600 * 1000 });
  });
});

describe('readCookie', () => {
  it('finds a cookie among several', () => {
    expect(
      readCookie('a=1; fena-test-task-session=abc_DEF-123; b=2', 'fena-test-task-session'),
    ).toBe('abc_DEF-123');
  });

  it('does not match a cookie whose name only ends the same way', () => {
    expect(readCookie('not_fena-test-task-session=x', 'fena-test-task-session')).toBeUndefined();
  });

  it('returns undefined for a missing header, an empty value or a broken escape', () => {
    expect(readCookie(undefined, 'fena-test-task-session')).toBeUndefined();
    expect(readCookie('fena-test-task-session=', 'fena-test-task-session')).toBeUndefined();
    expect(readCookie('fena-test-task-session=%E0%A4%A', 'fena-test-task-session')).toBeUndefined();
  });
});
