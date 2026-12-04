import { describe, expect, it } from 'vitest';
import {
  generateSecret,
  hashSecret,
  loginTokenExpiry,
  refusalReason,
  SESSION_MAX_AGE_SECONDS,
  sessionExpiry,
} from './secrets';

describe('secrets', () => {
  it('generates 32 random bytes as URL safe text, never the same twice', () => {
    const secret = generateSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(secret, 'base64url')).toHaveLength(32);
    expect(generateSecret()).not.toBe(secret);
  });

  it('hashes with SHA-256 as hex, and the hash is not the secret', () => {
    expect(hashSecret('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hashSecret('a')).not.toBe(hashSecret('b'));
  });

  it('expires a login token after 15 minutes and a session after 7 days', () => {
    const now = new Date('2026-12-04T10:00:00Z');
    expect(loginTokenExpiry(now).toISOString()).toBe('2026-12-04T10:15:00.000Z');
    expect(sessionExpiry(now).toISOString()).toBe('2026-12-11T10:00:00.000Z');
    expect(SESSION_MAX_AGE_SECONDS).toBe(7 * 24 * 3600);
  });
});

describe('refusalReason', () => {
  const now = new Date('2026-12-04T10:00:00Z');
  const row = (overrides: Partial<{ kind: string; consumedAt: Date | null; expiresAt: Date }>) => ({
    kind: 'customer',
    consumedAt: null,
    expiresAt: new Date('2026-12-04T10:10:00Z'),
    ...overrides,
  });

  it('says invalid for an unknown token and for a token of the other kind', () => {
    expect(refusalReason(undefined, 'customer', now)).toBe('LOGIN_LINK_INVALID');
    expect(refusalReason(row({ kind: 'admin' }), 'customer', now)).toBe('LOGIN_LINK_INVALID');
  });

  it('says used before expired', () => {
    const past = new Date('2026-12-04T09:00:00Z');
    expect(refusalReason(row({ consumedAt: past, expiresAt: past }), 'customer', now)).toBe(
      'LOGIN_LINK_USED',
    );
  });

  it('says expired when the time is up, including exactly at expiry', () => {
    expect(refusalReason(row({ expiresAt: now }), 'customer', now)).toBe('LOGIN_LINK_EXPIRED');
  });
});
