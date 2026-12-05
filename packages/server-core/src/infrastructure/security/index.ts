// Public surface of the security module.

/** Module with the Redis backed rate limiter and the Origin check. */
export { SecurityModule } from './security.module';

/** Rate limits that code applies itself, for example per email address. */
export { RateLimiter } from './rate-limit/rate-limiter';

/** The general rate limit of every API route, per client. Registered by the auth module. */
export { GeneralRateLimitGuard } from './rate-limit/general-rate-limit';
/** Tells the general limit who a request is when it has a live session; the auth module provides it. */
export { RateLimitClientResolver } from './rate-limit/general-rate-limit';
/** The members of the Express request the general limit reads. */
export type { RateLimitedRequest } from './rate-limit/general-rate-limit';
/** Marks a controller or route that the general rate limit never counts (the health checks). */
export { SkipGeneralRateLimit } from './rate-limit/general-rate-limit';
/** Marks a POST route that only reads (a preview), so the general rate limit counts it as a read. */
export { CountAsRead } from './rate-limit/general-rate-limit';
/** Injection token of the numbers of the general rate limit; tests override it. */
export { GENERAL_RATE_LIMITS } from './rate-limit/general-rate-limit';
/** The numbers of the general rate limit: reads, writes and the window. */
export type { GeneralRateLimits } from './rate-limit/general-rate-limit';
/** The production numbers of the general rate limit: 300 reads and 60 writes per minute. */
export { DEFAULT_GENERAL_RATE_LIMITS } from './rate-limit/general-rate-limit';
/** Reads (GET, HEAD, or `@CountAsRead()`) per client per minute on the whole API. */
export { GENERAL_READ_LIMIT } from './rate-limit/general-rate-limit';
/** Writes (every other request) per client per minute on the whole API. */
export { GENERAL_WRITE_LIMIT } from './rate-limit/general-rate-limit';
/** How many times a client's budget one address may spend before a session cookie is looked up. */
export { GENERAL_ADDRESS_CAP_FACTOR } from './rate-limit/general-rate-limit';
/** Window of the general rate limit, in milliseconds. */
export { GENERAL_RATE_LIMIT_WINDOW_MS } from './rate-limit/general-rate-limit';
