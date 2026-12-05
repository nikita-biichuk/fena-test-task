import {
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimiter, type RateLimit } from './rate-limiter';

/** Length of the window of the general rate limit, in milliseconds. */
export const GENERAL_RATE_LIMIT_WINDOW_MS = 60_000;

/** Reads (GET, HEAD, or a route marked `@CountAsRead()`) one client may make per window on the whole API. */
export const GENERAL_READ_LIMIT = 300;

/** Writes (every other request) one client may make per window on the whole API. */
export const GENERAL_WRITE_LIMIT = 60;

/** The numbers of the general rate limit. */
export interface GeneralRateLimits {
  /** Reads (GET, HEAD, or `@CountAsRead()`) per client per window. */
  reads: number;
  /** Writes (every other request) per client per window. */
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
  /** True when the request carries a session cookie at all. No I/O: a request without one is never looked up. */
  abstract carriesSession(request: RateLimitedRequest): boolean;

  /** A key of the request's live session, or `undefined` when it has none. May throw when the lookup fails. */
  abstract sessionKey(request: RateLimitedRequest): Promise<string | undefined>;
}

/**
 * How many times the per client budget one address may spend before its session is even looked up.
 * It is generous on purpose (many people can sit behind one address, and the session budget is the
 * real limit), and it exists so a flood of requests with made up cookies is refused from Redis
 * alone instead of costing a Postgres read each.
 */
export const GENERAL_ADDRESS_CAP_FACTOR = 10;

/** At most one warning about a failing session lookup per this many milliseconds. */
const LOOKUP_WARNING_INTERVAL_MS = 60_000;

const SKIP_GENERAL_RATE_LIMIT = 'SKIP_GENERAL_RATE_LIMIT';

/** Marks a controller or route the general rate limit never counts: the health checks. */
export const SkipGeneralRateLimit = (): ClassDecorator & MethodDecorator =>
  SetMetadata(SKIP_GENERAL_RATE_LIMIT, true);

const COUNT_AS_READ = 'COUNT_AS_READ';

/** Marks a route that only reads although it is a POST (a preview), so it spends the read budget. */
export const CountAsRead = (): MethodDecorator => SetMetadata(COUNT_AS_READ, true);

const READ_METHODS = new Set(['GET', 'HEAD']);

const MESSAGE = 'Too many requests, try again in a moment.';

/**
 * The general rate limit of every API route: `reads` GET or HEAD requests (or a route marked `@CountAsRead()`) and `writes` others per
 * window, per client. The client is the session when the request has a live one, else the IP
 * (`request.ip`, so `TRUST_PROXY` applies). A request with a session cookie first pays into a
 * generous per address cap (Redis only), and only then is its session looked up. Admins are limited too. Counters live in Redis through
 * `RateLimiter`, so the limit holds across API instances, and a Redis failure lets the request
 * through. Over the limit it throws `RateLimitedError`: 429 problem details with `Retry-After`.
 * The stricter limits of single routes (`@Throttle`, `RateLimiter.consume`) apply on top.
 */
@Injectable()
export class GeneralRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(GeneralRateLimitGuard.name);
  private lastLookupWarning = 0;
  private lookupFailures = 0;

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
    const countsAsRead = this.reflector.get<boolean | undefined>(
      COUNT_AS_READ,
      context.getHandler(),
    );
    const read = countsAsRead === true || READ_METHODS.has((request.method ?? 'GET').toUpperCase());
    const rule = (name: string, subject: string, limit: number): RateLimit => ({
      name,
      subject,
      limit,
      windowMs: this.limits.windowMs,
    });
    const kind = read ? 'read' : 'write';
    const limit = read ? this.limits.reads : this.limits.writes;
    const address = `ip:${request.ip ?? 'unknown'}`;

    if (!this.resolver.carriesSession(request)) {
      await this.limiter.consume([rule(`general-${kind}`, address, limit)], MESSAGE);
      return true;
    }
    // Before the session is looked up (a Postgres read), the address pays into a generous cap, so a
    // flood is refused from Redis alone.
    await this.limiter.consume(
      [rule(`general-${kind}-address`, address, limit * GENERAL_ADDRESS_CAP_FACTOR)],
      MESSAGE,
    );
    const session = await this.sessionOf(request);
    await this.limiter.consume(
      [rule(`general-${kind}`, session ? `session:${session}` : address, limit)],
      MESSAGE,
    );
    return true;
  }

  private async sessionOf(request: RateLimitedRequest): Promise<string | undefined> {
    try {
      return await this.resolver.sessionKey(request);
    } catch (error) {
      // Postgres trouble must not take the API down: fall back to the address, like a visitor.
      this.lookupFailures += 1;
      const now = Date.now();
      if (now - this.lastLookupWarning >= LOOKUP_WARNING_INTERVAL_MS) {
        this.logger.warn(
          `Session lookup for the rate limit failed (${this.lookupFailures} since the last warning): ${(error as Error).message}`,
        );
        this.lastLookupWarning = now;
        this.lookupFailures = 0;
      }
      return undefined;
    }
  }
}
