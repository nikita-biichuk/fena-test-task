// Public surface of the security module.
/** Module with the Redis backed rate limiter and the Origin check. */
export { SecurityModule } from './security.module';
/** Throttler storage that keeps counters in Redis. */
export { RedisThrottlerStorage } from './redis-throttler.storage';
