import { createHash, randomBytes } from 'node:crypto';
import { SESSION_TTL_DAYS } from '@fena-test-task/shared';
import type { AuthKind, LoginLinkErrorCode } from '@fena-test-task/shared';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function generateSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** Only this is stored, so a database leak cannot log anyone in. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export const SESSION_MAX_AGE_SECONDS = (SESSION_TTL_DAYS * DAY_MS) / 1000;

export interface RefusedLoginToken {
  kind: string;
  consumedAt: Date | null;
  /** Judged by the database clock, which decides whether a token works. */
  expired: boolean;
}

export function refusalReason(
  row: RefusedLoginToken | undefined,
  kind: AuthKind,
): LoginLinkErrorCode {
  if (!row || row.kind !== kind) return 'LOGIN_LINK_INVALID';
  if (row.consumedAt) return 'LOGIN_LINK_USED';
  if (row.expired) return 'LOGIN_LINK_EXPIRED';
  return 'LOGIN_LINK_INVALID';
}
