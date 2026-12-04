// Public surface of the idempotency module.
/** Idempotency module, loaded by the api and the worker. */
export { IdempotencyModule } from './idempotency.module';
/** Makes an endpoint safe to retry: claims keys, replays responses, refuses reuse. */
export { IdempotencyService } from './idempotency.service';
/** What one use of an idempotency key is about. */
export type { IdempotentRequest } from './idempotency.service';
/** The response of idempotent work. */
export type { IdempotentResponse } from './idempotency.service';
/** The answer of `execute`, with a flag for a stored response. */
export type { IdempotentResult } from './idempotency.service';
/** How many hours a key counts. */
export { IDEMPOTENCY_TTL_HOURS } from './idempotency.service';
/** Seconds a claim blocks duplicates while its first request runs. */
export { IDEMPOTENCY_LEASE_SECONDS } from './idempotency.service';
