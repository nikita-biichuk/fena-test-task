import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** A new private order token: 32 random bytes, URL safe. Shown once, only its hash is stored. */
export function generateAccessToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex hash of a token, the only form that is stored. */
export function hashAccessToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** True when `token` hashes to `storedHash`, compared in constant time. */
export function tokenMatches(token: string, storedHash: string): boolean {
  const given = Buffer.from(hashAccessToken(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}
