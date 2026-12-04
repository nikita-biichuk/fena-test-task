import { describe, expect, it } from 'vitest';
import { readCookie } from './session-cookie';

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
