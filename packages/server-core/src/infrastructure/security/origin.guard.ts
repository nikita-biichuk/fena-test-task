import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { SESSION_COOKIE_NAME } from '@fena-test-task/shared';
import { ApiConfig } from '../config';
import { ForbiddenError } from '../errors';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const SESSION_COOKIE = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=`);

/** Refuses cross site state changes by their `Origin`, a second layer next to `SameSite=Lax`. */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: ApiConfig) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (!STATE_CHANGING.has(request.method ?? '')) return true;
    // A browser sends `Origin` on every cross site request that changes state.
    const origin = request.headers.origin;
    if (origin !== undefined) {
      if (this.config.webOrigins.includes(origin)) return true;
      throw this.refusal();
    }
    // No session cookie (curl, server to server, login) means nothing to forge.
    if (!SESSION_COOKIE.test(request.headers.cookie ?? '')) return true;
    // A cookie without `Origin` must still show the request comes from our app.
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
