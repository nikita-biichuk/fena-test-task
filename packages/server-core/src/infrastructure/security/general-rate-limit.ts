import {
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimiter } from './rate-limiter';

/** Length of the window of the general rate limit, in milliseconds. */
export const GENERAL_RATE_LIMIT_WINDOW_MS = 60_000;

/** Reads (GET, HEAD) one client may make per window on the whole API. */
export const GENERAL_READ_LIMIT = 300;

/** Writes (every other method) one client may make per window on the whole API. */
export const GENERAL_WRITE_LIMIT = 60;

/** The numbers of the general rate limit. */
export interface GeneralRateLimits {
  /** Reads (GET, HEAD) per client per window. */
  reads: number;
  /** Writes (every other method) per client per window. */
  writes: number;
  windowMs: number;
}

/** The production numbers of the general rate limit. */
export const DEFAULT_GENERAL_RATE_LIMITS: GeneralRateLimits = {
  reads: GENERAL_READ_LIMIT,
  writes: GENERAL_WRITE_LIMIT,
  windowMs: GENERAL_RATE_LIMIT_WINDOW_MS,
};

/** Injection token of the `GeneralRateLimits` in force. Tests override it to trip a limit with a few requests, or to lift it. */
export const GENERAL_RATE_LIMITS = Symbol('GENERAL_RATE_LIMITS');

/** The members of the Express request the general limit reads. */
export interface RateLimitedRequest {
  method?: string;
  /** The client address, already resolved by Express with the `TRUST_PROXY` setting. */
  ip?: string;
  headers: { cookie?: string };
}

/**
 * Tells the general rate limit who a request is when it has a live session, so a session is
 * limited as one client wherever it connects from. The auth module provides it (only it knows
 * sessions); infrastructure never imports it. A cookie that names no live session is not a session.
 */
export abstract class RateLimitClientResolver {
  /** A key of the request's live session, or `undefined` when it has none. Never throws. */
  abstract sessionKey(request: RateLimitedRequest): Promise<string | undefined>;
}

const SKIP_GENERAL_RATE_LIMIT = 'SKIP_GENERAL_RATE_LIMIT';

/** Marks a controller or route the general rate limit never counts: the health checks. */
export const SkipGeneralRateLimit = (): ClassDecorator & MethodDecorator =>
  SetMetadata(SKIP_GENERAL_RATE_LIMIT, true);

const READ_METHODS = new Set(['GET', 'HEAD']);

const MESSAGE = 'Too many requests, try again in a moment.';

/**
 * The general rate limit of every API route: `reads` GET or HEAD requests and `writes` others per
 * window, per client. The client is the session when the request has a live one, else the IP
 * (`request.ip`, so `TRUST_PROXY` applies). Admins are limited too. Counters live in Redis through
 * `RateLimiter`, so the limit holds across API instances, and a Redis failure lets the request
 * through. Over the limit it throws `RateLimitedError`: 429 problem details with `Retry-After`.
 * The stricter limits of single routes (`@Throttle`, `RateLimiter.consume`) apply on top.
 */
@Injectable()
export class GeneralRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(GeneralRateLimitGuard.name);

  constructor(
    private readonly limiter: RateLimiter,
    private readonly reflector: Reflector,
    private readonly resolver: RateLimitClientResolver,
    @Inject(GENERAL_RATE_LIMITS) private readonly limits: GeneralRateLimits,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const skip = this.reflector.getAllAndOverride<boolean | undefined>(SKIP_GENERAL_RATE_LIMIT, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const request = context.switchToHttp().getRequest<RateLimitedRequest>();
    const read = READ_METHODS.has((request.method ?? 'GET').toUpperCase());
    await this.limiter.consume(
      [
        {
          name: read ? 'general-read' : 'general-write',
          subject: await this.clientOf(request),
          limit: read ? this.limits.reads : this.limits.writes,
          windowMs: this.limits.windowMs,
        },
      ],
      MESSAGE,
    );
    return true;
  }

  private async clientOf(request: RateLimitedRequest): Promise<string> {
    try {
      const session = await this.resolver.sessionKey(request);
      if (session) return `session:${session}`;
    } catch (error) {
      // Postgres trouble must not take the API down: fall back to the address, like a visitor.
      this.logger.warn(`Session lookup for the rate limit failed: ${(error as Error).message}`);
    }
    return `ip:${request.ip ?? 'unknown'}`;
  }
}
