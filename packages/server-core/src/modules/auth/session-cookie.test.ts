import { describe, expect, it } from 'vitest';
import type { AppConfig } from '../config';
import { SESSION_COOKIE_NAME, setSessionCookie, readCookie } from './session-cookie';

function cookieOptionsFor(nodeEnv: AppConfig['nodeEnv']): Record<string, unknown> {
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
  );
  return options;
}

describe('setSessionCookie', () => {
  it('is Secure outside development, so a plain http dev server can still log in', () => {
    expect(cookieOptionsFor('development')).toMatchObject({ secure: false, httpOnly: true });
    expect(cookieOptionsFor('test')).toMatchObject({ secure: true, httpOnly: true });
    expect(cookieOptionsFor('production')).toMatchObject({ secure: true, sameSite: 'lax' });
    expect(SESSION_COOKIE_NAME).toBe('fena_session');
  });
});

describe('readCookie', () => {
  it('finds a cookie among several', () => {
    expect(readCookie('a=1; fena_session=abc_DEF-123; b=2', 'fena_session')).toBe('abc_DEF-123');
  });

  it('does not match a cookie whose name only ends the same way', () => {
    expect(readCookie('not_fena_session=x', 'fena_session')).toBeUndefined();
  });

  it('returns undefined for a missing header, an empty value or a broken escape', () => {
    expect(readCookie(undefined, 'fena_session')).toBeUndefined();
    expect(readCookie('fena_session=', 'fena_session')).toBeUndefined();
    expect(readCookie('fena_session=%E0%A4%A', 'fena_session')).toBeUndefined();
  });
});
