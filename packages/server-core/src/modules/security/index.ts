// Public surface of the security module.

/** Module with the Redis backed rate limiter and the Origin check. */
export { SecurityModule } from './security.module';

/** Rate limits that code applies itself, for example per email address. */
export { RateLimiter } from './rate-limiter';

/** One rule of `RateLimiter.consume`. */
export type { RateLimit } from './rate-limiter';
