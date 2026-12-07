import { describe, expect, it } from 'vitest';
import { generateSecret, hashSecret, refusalReason, sessionLifetime } from './secrets';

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

  it('slides a customer session for 7 days with no hard end', () => {
    expect(sessionLifetime('customer')).toEqual({
      slidingSeconds: 7 * 24 * 3600,
      absoluteSeconds: null,
    });
  });

  it('slides an admin session for 12 hours and ends it after 24 at most', () => {
    expect(sessionLifetime('admin')).toEqual({
      slidingSeconds: 12 * 3600,
      absoluteSeconds: 24 * 3600,
    });
  });
});

describe('refusalReason', () => {
  const row = (
    overrides: Partial<{
      kind: string;
      subjectId: string;
      consumedAt: Date | null;
      expired: boolean;
    }>,
  ) => ({
    kind: 'customer',
    subjectId: 'c1',
    consumedAt: null,
    expired: false,
    ...overrides,
  });

  it('says invalid for an unknown token and for a token of the other kind', () => {
    expect(refusalReason(undefined, 'customer')).toBe('LOGIN_LINK_INVALID');
    expect(refusalReason(row({ kind: 'admin' }), 'customer')).toBe('LOGIN_LINK_INVALID');
  });

  it('says used before expired', () => {
    const past = new Date('2026-12-04T09:00:00Z');
    expect(refusalReason(row({ consumedAt: past, expired: true }), 'customer')).toBe(
      'LOGIN_LINK_USED',
    );
  });

  it('says expired when the database says the time is up', () => {
    expect(refusalReason(row({ expired: true }), 'customer')).toBe('LOGIN_LINK_EXPIRED');
  });
});
