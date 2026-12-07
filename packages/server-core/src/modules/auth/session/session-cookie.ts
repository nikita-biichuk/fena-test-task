import { SESSION_COOKIE_NAME, type AuthKind } from '@fena-test-task/shared';
import { AppConfig } from '../../../infrastructure/config';
import { sessionLifetime } from '../domain/secrets';

export { SESSION_COOKIE_NAME };

export interface CookieResponse {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie(name: string, options: Record<string, unknown>): unknown;
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    if (value === '') return undefined;
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// `httpOnly` hides it from scripts, `SameSite=Lax` keeps it off cross
// site writes, `Secure` is on everywhere but local development.
function cookieOptions(config: AppConfig): Record<string, unknown> {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv !== 'development',
    path: '/',
  };
}

/** Call again on use to keep the cookie as long as the session. */
export function setSessionCookie(
  response: CookieResponse,
  config: AppConfig,
  sessionId: string,
  kind: AuthKind,
): void {
  response.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...cookieOptions(config),
    maxAge: sessionLifetime(kind).slidingSeconds * 1000,
  });
}

export function clearSessionCookie(response: CookieResponse, config: AppConfig): void {
  response.clearCookie(SESSION_COOKIE_NAME, cookieOptions(config));
}
