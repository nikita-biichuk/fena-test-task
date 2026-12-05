import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Redis } from 'ioredis';
import { RateLimitedError } from '../../errors';
import { REDIS_CLIENT } from '../../redis';
import { RedisThrottlerStorage } from './redis-throttler.storage';

export interface RateLimit {
  name: string;
  /**
   * Hashed before it reaches Redis, so keys do not show it in plain text (a guessable value can
   * still be matched by hashing guesses).
   */
  subject: string;
  limit: number;
  windowMs: number;
}

/**
 * For rules the route decorators cannot express (the subject is a value from the validated body, or
 * two limits share one route). Counters live in Redis, so a limit holds across every API instance.
 */
@Injectable()
export class RateLimiter {
  private readonly storage: RedisThrottlerStorage;

  constructor(@Inject(REDIS_CLIENT) redis: Redis) {
    this.storage = new RedisThrottlerStorage(redis);
  }

  /** A hit that is refused is not counted again. */
  async consume(rules: readonly RateLimit[], message: string): Promise<void> {
    for (const rule of rules) {
      const key = createHash('sha256').update(rule.subject).digest('hex');
      // Block duration 0 blocks until the window ends: a plain fixed window.
      const result = await this.storage.increment(key, rule.windowMs, rule.limit, 0, rule.name);
      if (result.isBlocked) {
        throw new RateLimitedError(message, result.timeToBlockExpire);
      }
    }
  }
}
