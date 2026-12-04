import { createHash, randomBytes } from 'node:crypto';
import { SESSION_TTL_DAYS } from '@fena-test-task/shared';
import type { AuthKind, LoginLinkErrorCode } from '@fena-test-task/shared';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** A fresh secret: 32 random bytes, URL safe. Used for login tokens and session IDs. */
export function generateSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 of a secret as hex. Only this is stored, so a database leak cannot log anyone in. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

/** Seconds a session cookie lives: the same 7 days the session itself lasts. */
export const SESSION_MAX_AGE_SECONDS = (SESSION_TTL_DAYS * DAY_MS) / 1000;

/** What is known about a login token that could not be used. */
export interface RefusedLoginToken {
  kind: string;
  consumedAt: Date | null;
  /** Past its expiry, as the database clock sees it (the clock that decides whether a token works). */
  expired: boolean;
}

/**
 * Why a login token was refused: unknown or for the other kind of login, already used, or
 * expired. Used only for the message shown to whoever holds the token.
 */
export function refusalReason(
  row: RefusedLoginToken | undefined,
  kind: AuthKind,
): LoginLinkErrorCode {
  if (!row || row.kind !== kind) return 'LOGIN_LINK_INVALID';
  if (row.consumedAt) return 'LOGIN_LINK_USED';
  if (row.expired) return 'LOGIN_LINK_EXPIRED';
  return 'LOGIN_LINK_INVALID';
}
