import { createHash, randomBytes } from 'node:crypto';
import {
  ADMIN_SESSION_MAX_HOURS,
  ADMIN_SESSION_TTL_HOURS,
  SESSION_TTL_DAYS,
} from '@fena-test-task/shared';
import type { AuthKind, LoginLinkErrorCode } from '@fena-test-task/shared';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function generateSecret(): string {
  return randomBytes(32).toString('base64url');
}

/** Only this is stored, so a database leak cannot log anyone in. */
export function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

export interface SessionLifetime {
  /** How long after its last use a session stays valid. */
  slidingSeconds: number;
  /** Counted from the login; null when a session may slide for as long as it is used. */
  absoluteSeconds: number | null;
}

/** An admin session is short and has a hard end; a customer's slides for days. */
export function sessionLifetime(kind: AuthKind): SessionLifetime {
  return kind === 'admin'
    ? {
        slidingSeconds: (ADMIN_SESSION_TTL_HOURS * HOUR_MS) / 1000,
        absoluteSeconds: (ADMIN_SESSION_MAX_HOURS * HOUR_MS) / 1000,
      }
    : { slidingSeconds: (SESSION_TTL_DAYS * DAY_MS) / 1000, absoluteSeconds: null };
}

export interface RefusedLoginToken {
  kind: string;
  subjectId: string;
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
