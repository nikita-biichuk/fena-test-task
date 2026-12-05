import {
  createParamDecorator,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthKind } from '@fena-test-task/shared';
import { AppConfig } from '../../infrastructure/config';
import { ForbiddenError, UnauthorizedError } from '../../infrastructure/errors';
import {
  readCookie,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type CookieResponse,
} from './session/session-cookie';
import { SessionService, type ActiveSession, type Principal } from './session/session.service';

interface AuthenticatedRequest {
  headers: { cookie?: string };
  principal?: Principal;
}

/**
 * When `check` does not refuse, the session slid forward, so the browser cookie is refreshed to
 * last as long.
 */
async function findSession(
  sessions: SessionService,
  config: AppConfig,
  context: ExecutionContext,
  check?: (principal: Principal) => void,
): Promise<ActiveSession | null> {
  const http = context.switchToHttp();
  const request = http.getRequest<AuthenticatedRequest>();
  const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
  const session = await sessions.find(rawId);
  if (!session) return null;
  check?.(session.principal);
  if (session.refreshed && rawId) {
    setSessionCookie(http.getResponse<CookieResponse>(), config, rawId);
  }
  request.principal = session.principal;
  return session;
}

async function authorize(
  sessions: SessionService,
  config: AppConfig,
  context: ExecutionContext,
  kind: AuthKind,
): Promise<boolean> {
  if (context.getType() !== 'http') return true;
  const session = await findSession(sessions, config, context, (principal) => {
    if (principal.kind !== kind) {
      throw new ForbiddenError(
        kind === 'customer'
          ? 'Admins cannot use customer endpoints.'
          : 'This endpoint is for admins only.',
      );
    }
  });
  if (!session) throw new UnauthorizedError();
  return true;
}

/** 401 without a session, 403 with an admin session (admins cannot buy). */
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

/** 401 without a session, 403 with a customer session. */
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

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const principal = context.switchToHttp().getRequest<AuthenticatedRequest>().principal;
    if (!principal) throw new UnauthorizedError();
    return principal;
  },
);

/**
 * For endpoints that serve guests and logged in customers (the product list, a private order link).
 */
@Injectable()
export class OptionalSessionGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    await findSession(this.sessions, this.config, context);
    return true;
  }
}

export const OptionalPrincipal = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Principal | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().principal,
);
