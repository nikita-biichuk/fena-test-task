import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis';
import { OriginGuard } from './origin.guard';
import { RateLimiter } from './rate-limiter';
import { RedisThrottlerStorage } from './redis-throttler.storage';

// A generous default for every route. Endpoint specific limits come with their endpoints.
const DEFAULT_LIMIT = 600;
const DEFAULT_WINDOW_MS = 60_000;

/** Rate limit infrastructure (Redis backed) and the Origin check for state changing requests. */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        throttlers: [{ name: 'default', ttl: DEFAULT_WINDOW_MS, limit: DEFAULT_LIMIT }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    RateLimiter,
  ],
  exports: [RateLimiter],
})
export class SecurityModule {}
