import {
  createParamDecorator,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthKind } from '@fena-test-task/shared';
import { AppConfig } from '../config';
import { ForbiddenError, UnauthorizedError } from '../errors';
import {
  readCookie,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type CookieResponse,
} from './session-cookie';
import { SessionService, type Principal } from './session.service';

/** The members of the Express request the guards read and set. */
export interface AuthenticatedRequest {
  headers: { cookie?: string };
  /** Set by `CustomerGuard` and `AdminGuard`. Read it with `@CurrentPrincipal()`. */
  principal?: Principal;
}

/** Looks for a session on a request. Slides it and refreshes the cookie when it was used. */
async function authorize(
  sessions: SessionService,
  config: AppConfig,
  context: ExecutionContext,
  kind: AuthKind,
): Promise<boolean> {
  if (context.getType() !== 'http') return true;
  const http = context.switchToHttp();
  const request = http.getRequest<AuthenticatedRequest>();
  const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
  const session = await sessions.find(rawId);
  if (!session) throw new UnauthorizedError();
  if (session.principal.kind !== kind) {
    throw new ForbiddenError(
      kind === 'customer'
        ? 'Admins cannot use customer endpoints.'
        : 'This endpoint is for admins only.',
    );
  }
  // The session slid forward, so keep the browser cookie as long as the session.
  if (session.refreshed && rawId) {
    setSessionCookie(http.getResponse<CookieResponse>(), config, rawId);
  }
  request.principal = session.principal;
  return true;
}

/**
 * Lets a request through only with a customer session: 401 without a session, 403 with an admin
 * session (admins cannot buy). Read who it is with `@CurrentPrincipal()`.
 */
@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return authorize(this.sessions, this.config, context, 'customer');
  }
}

/**
 * Lets a request through only with an admin session: 401 without a session, 403 with a customer
 * session. Read who it is with `@CurrentPrincipal()`.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    return authorize(this.sessions, this.config, context, 'admin');
  }
}

/** Parameter decorator: the principal (kind and ID) the guard found. Only on guarded routes. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const principal = context.switchToHttp().getRequest<AuthenticatedRequest>().principal;
    if (!principal) throw new UnauthorizedError();
    return principal;
  },
);

/**
 * Never refuses a request. Looks for a session and, when there is one, makes the principal
 * available to `@OptionalPrincipal()`. For endpoints that serve guests and logged in customers
 * (the product list, a private order link). Slides the session like the other guards do.
 */
@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
    const session = await this.sessions.find(rawId);
    if (!session) return true;
    if (session.refreshed && rawId) {
      setSessionCookie(http.getResponse<CookieResponse>(), this.config, rawId);
    }
    request.principal = session.principal;
    return true;
  }
}

/** Parameter decorator: the principal `OptionalSessionGuard` found, or `undefined` for a guest. */
export const OptionalPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().principal,
);
