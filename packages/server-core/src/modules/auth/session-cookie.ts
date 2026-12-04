import { AppConfig } from '../config';
import { SESSION_MAX_AGE_SECONDS } from './domain/secrets';

/** Name of the session cookie. Its value is the raw session ID; only a hash of it is stored. */
export const SESSION_COOKIE_NAME = 'fena_session';

/** The few members of the Express response used to set and clear the cookie. */
export interface CookieResponse {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie(name: string, options: Record<string, unknown>): unknown;
}

/** Reads one cookie from a `Cookie` request header. Returns undefined when it is missing or empty. */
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

/**
 * Attributes of the session cookie: `httpOnly` (scripts cannot read it), `SameSite=Lax` (not sent
 * on cross site requests that change state), `Secure` everywhere except local development.
 */
function cookieOptions(config: AppConfig): Record<string, unknown> {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv !== 'development',
    path: '/',
  };
}

/** Sets the session cookie for 7 days. Call again on use to keep the cookie as long as the session. */
export function setSessionCookie(
  response: CookieResponse,
  config: AppConfig,
  sessionId: string,
): void {
  response.cookie(SESSION_COOKIE_NAME, sessionId, {
    ...cookieOptions(config),
    maxAge: SESSION_MAX_AGE_SECONDS * 1000,
  });
}

/** Removes the session cookie from the browser. */
export function clearSessionCookie(response: CookieResponse, config: AppConfig): void {
  response.clearCookie(SESSION_COOKIE_NAME, cookieOptions(config));
}
