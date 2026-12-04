import { Body, Controller, Delete, Get, Header, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createZodDto } from 'nestjs-zod';
import {
  createSessionRequestSchema,
  loginLinkRequestSchema,
  normalizeEmail,
  type AuthKind,
  type LoginLinkResponse,
  type MeResponse,
  type SessionUser,
} from '@fena-test-task/shared';
import { AppConfig } from '../config';
import { RateLimiter } from '../security';
import { AuthService, type RequestOrigin } from './auth.service';
import { LOGIN_LINK_LIMITS } from './domain/login-limits';
import {
  clearSessionCookie,
  readCookie,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  type CookieResponse,
} from './session-cookie';
import { SessionService } from './session.service';

class LoginLinkRequestDto extends createZodDto(loginLinkRequestSchema) {}
class CreateSessionRequestDto extends createZodDto(createSessionRequestSchema) {}

/** The members of the Express request this controller reads. */
interface HttpRequest {
  ip?: string;
  headers: { cookie?: string; 'user-agent'?: string };
}

const originOf = (request: HttpRequest): RequestOrigin => ({
  ...(request.ip ? { ip: request.ip } : {}),
  ...(request.headers['user-agent'] ? { userAgent: request.headers['user-agent'] } : {}),
});

/** Magic link login, session and logout under `/api/auth`. */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly limiter: RateLimiter,
    private readonly config: AppConfig,
  ) {}

  /** Customer login page: asks for a link. Answers the same for known and unknown emails. */
  @Post('customer/login-link')
  @HttpCode(202)
  customerLoginLink(
    @Body() body: LoginLinkRequestDto,
    @Req() request: HttpRequest,
  ): Promise<LoginLinkResponse> {
    return this.requestLink('customer', body, request);
  }

  /** Admin login page: asks for a link against the admins table. */
  @Post('admin/login-link')
  @HttpCode(202)
  adminLoginLink(
    @Body() body: LoginLinkRequestDto,
    @Req() request: HttpRequest,
  ): Promise<LoginLinkResponse> {
    return this.requestLink('admin', body, request);
  }

  /** Trades a customer login token for a session cookie. */
  @Post('customer/session')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  customerSession(
    @Body() body: CreateSessionRequestDto,
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<SessionUser> {
    return this.openSession('customer', body.token, request, response);
  }

  /** Trades an admin login token for a session cookie. */
  @Post('admin/session')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  adminSession(
    @Body() body: CreateSessionRequestDto,
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<SessionUser> {
    return this.openSession('admin', body.token, request, response);
  }

  /** Who is logged in, or `{ user: null }` for a visitor. A visitor is not an error, so no 401 shows in the browser. */
  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<MeResponse> {
    const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
    const session = await this.sessions.find(rawId);
    const user = session ? await this.auth.userFor(session.principal) : null;
    if (session && user && session.refreshed && rawId) {
      setSessionCookie(response, this.config, rawId);
    }
    return { user };
  }

  /** Ends the session at once and clears the cookie. Safe to call when already logged out. */
  @Delete('session')
  @Header('Cache-Control', 'no-store')
  @HttpCode(204)
  async logout(
    @Req() request: HttpRequest,
    @Res({ passthrough: true }) response: CookieResponse,
  ): Promise<void> {
    await this.auth.logout(
      readCookie(request.headers.cookie, SESSION_COOKIE_NAME),
      originOf(request),
    );
    clearSessionCookie(response, this.config);
  }

  private async requestLink(
    kind: AuthKind,
    body: LoginLinkRequestDto,
    request: HttpRequest,
  ): Promise<LoginLinkResponse> {
    // Limits count every request, known email or not, so they leak nothing and cannot be used to probe.
    await this.limiter.consume(
      [
        {
          name: `login-link-${kind}-ip`,
          subject: request.ip ?? 'unknown',
          ...LOGIN_LINK_LIMITS.perIp,
        },
        {
          name: `login-link-${kind}-email`,
          subject: normalizeEmail(body.email),
          ...LOGIN_LINK_LIMITS.perEmail,
        },
      ],
      'Too many login link requests. Try again later.',
    );
    await this.auth.requestLoginLink(kind, body, originOf(request));
    return { status: 'accepted' };
  }

  private async openSession(
    kind: AuthKind,
    token: string,
    request: HttpRequest,
    response: CookieResponse,
  ): Promise<SessionUser> {
    const { session, user } = await this.auth.createSession(kind, token, originOf(request));
    setSessionCookie(response, this.config, session.id);
    return user;
  }
}
