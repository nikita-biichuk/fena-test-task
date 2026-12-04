import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { AppConfig } from '../config';
import { ForbiddenError } from '../errors';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF defence for cookie sessions: a browser sends an `Origin` header on every cross site
 * request that changes state, so one that is not our web app is refused. Requests without
 * the header (curl, server to server, tests) are not browsers and pass.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    if (!STATE_CHANGING.has(request.method ?? '')) return true;
    const origin = request.headers.origin;
    if (origin === undefined || this.config.webOrigins.includes(origin)) return true;
    throw new ForbiddenError('This origin is not allowed.', { code: 'ORIGIN_NOT_ALLOWED' });
  }
}
