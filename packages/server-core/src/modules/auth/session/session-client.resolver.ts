import { Injectable } from '@nestjs/common';
import { SESSION_COOKIE_NAME } from '@fena-test-task/shared';
import { RateLimitClientResolver, type RateLimitedRequest } from '../../../infrastructure/security';
import { hashSecret } from '../domain/secrets';
import { readCookie } from './session-cookie';
import { SessionService } from './session.service';

/** How long, in milliseconds, the answer for one cookie is remembered in this process. */
export const SESSION_CLIENT_CACHE_MS = 30_000;

/** How many cookies one process remembers at most; the oldest is dropped first. */
const SESSION_CLIENT_CACHE_SIZE = 5_000;

/**
 * Gives the general rate limit the live session of a request, so a session is one client wherever it
 * connects from. The answer for a cookie (a session, or none) is remembered for a short time, so a
 * client that repeats one cookie costs one Postgres read per interval, not one per request. The
 * cache only decides which budget a request counts against: a session that ended can still count
 * as itself for up to `SESSION_CLIENT_CACHE_MS`.
 */
@Injectable()
export class SessionClientResolver extends RateLimitClientResolver {
  private readonly remembered = new Map<string, { key: string | undefined; until: number }>();

  constructor(private readonly sessions: SessionService) {
    super();
  }

  carriesSession(request: RateLimitedRequest): boolean {
    return readCookie(request.headers.cookie, SESSION_COOKIE_NAME) !== undefined;
  }

  async sessionKey(request: RateLimitedRequest): Promise<string | undefined> {
    const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
    if (!rawId) return undefined;
    const cacheKey = hashSecret(rawId);
    const now = Date.now();
    const known = this.remembered.get(cacheKey);
    if (known && known.until > now) return known.key;

    const key = (await this.sessions.identify(rawId)) ?? undefined;
    // A failed lookup throws above and is not remembered.
    this.remembered.delete(cacheKey);
    if (this.remembered.size >= SESSION_CLIENT_CACHE_SIZE) {
      const oldest = this.remembered.keys().next();
      if (!oldest.done) this.remembered.delete(oldest.value);
    }
    this.remembered.set(cacheKey, { key, until: now + SESSION_CLIENT_CACHE_MS });
    return key;
  }
}
