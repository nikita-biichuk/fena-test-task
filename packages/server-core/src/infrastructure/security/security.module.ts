import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { THROTTLER_LIMIT } from '@nestjs/throttler/dist/throttler.constants';
import type { ExecutionContext } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis';
import { DEFAULT_GENERAL_RATE_LIMITS, GENERAL_RATE_LIMITS } from './rate-limit/general-rate-limit';
import { OriginGuard } from './origin.guard';
import { RateLimiter } from './rate-limit/rate-limiter';
import { RedisThrottlerStorage } from './rate-limit/redis-throttler.storage';

// Only a route with its own `@Throttle({ default: ... })` is counted by the route throttler;
// every other route gets the general limit (`GeneralRateLimitGuard`), per client, not per address.
const DEFAULT_LIMIT = 600;
const DEFAULT_WINDOW_MS = 60_000;

// `THROTTLER_LIMIT` is no public API (a deep import that works as the package has no `exports`
// map); `general-rate-limit.int.test.ts` fails if an upgrade changes the metadata key.
function hasRouteLimit(context: ExecutionContext): boolean {
  return [context.getHandler(), context.getClass()].some(
    (target) => Reflect.getMetadata(`${THROTTLER_LIMIT}default`, target) !== undefined,
  );
}

/** Rate limit infrastructure, the general limit numbers and the Origin check. */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        throttlers: [
          {
            name: 'default',
            ttl: DEFAULT_WINDOW_MS,
            limit: DEFAULT_LIMIT,
            skipIf: (context) => !hasRouteLimit(context),
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: GENERAL_RATE_LIMITS, useValue: DEFAULT_GENERAL_RATE_LIMITS },
    RateLimiter,
  ],
  exports: [RateLimiter, GENERAL_RATE_LIMITS],
})
export class SecurityModule {}
