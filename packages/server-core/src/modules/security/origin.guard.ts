import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { AppConfig } from '../config';
import { ForbiddenError } from '../errors';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// The cookie is named in the auth module; the security module cannot import it (auth imports security).
const SESSION_COOKIE = /(?:^|;\s*)fena_session=/;

/**
 * CSRF defence for cookie sessions, a second layer next to the `SameSite=Lax` cookie. A browser
 * sends an `Origin` header on every cross site request that changes state, so one that is not our
 * web app is refused. A request with no `Origin` that carries a session cookie must still show it
 * comes from our app: `Sec-Fetch-Site: same-origin` or `none`, or a `Referer` of an allowed
 * origin; with none of the three it is refused. A request with no session cookie (curl, server to
 * server, login) has nothing to forge and passes.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (!STATE_CHANGING.has(request.method ?? '')) return true;
    const origin = request.headers.origin;
    if (origin !== undefined) {
      if (this.config.webOrigins.includes(origin)) return true;
      throw this.refusal();
    }
    if (!SESSION_COOKIE.test(request.headers.cookie ?? '')) return true;
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite === 'same-origin' || fetchSite === 'none') return true;
    if (this.isAllowedReferer(request.headers.referer)) return true;
    throw this.refusal();
  }

  private isAllowedReferer(referer: string | undefined): boolean {
    if (!referer) return false;
    try {
      return this.config.webOrigins.includes(new URL(referer).origin);
    } catch {
      return false;
    }
  }

  private refusal(): ForbiddenError {
    return new ForbiddenError('This origin is not allowed.', { code: 'ORIGIN_NOT_ALLOWED' });
  }
}
