import { Injectable } from '@nestjs/common';
import { SESSION_COOKIE_NAME } from '@fena-test-task/shared';
import { RateLimitClientResolver, type RateLimitedRequest } from '../../infrastructure/security';
import { readCookie } from './session-cookie';
import { SessionService } from './session.service';

/** Gives the general rate limit the live session of a request, so a session is one client wherever it connects from. */
@Injectable()
export class SessionClientResolver extends RateLimitClientResolver {
  constructor(private readonly sessions: SessionService) {
    super();
  }

  async sessionKey(request: RateLimitedRequest): Promise<string | undefined> {
    const rawId = readCookie(request.headers.cookie, SESSION_COOKIE_NAME);
    return (await this.sessions.identify(rawId)) ?? undefined;
  }
}
