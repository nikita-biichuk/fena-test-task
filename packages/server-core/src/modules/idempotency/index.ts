// Public surface of the idempotency module.
/** Idempotency module, loaded by the api and the worker. */
export { IdempotencyModule } from './idempotency.module';
/** Makes an endpoint safe to retry: claims keys, replays responses, refuses reuse. */
export { IdempotencyService } from './idempotency.service';
/** Fingerprint of a request body, as stored with its key. */
export { requestHash } from './domain/request-hash';
/** The answer of `execute`, with a flag for a stored response. */
export type { IdempotentResult } from './idempotency.service';
/** The response header that marks a replayed answer. */
export { IDEMPOTENT_REPLAYED_HEADER } from './idempotency.service';
/** The member of the response a controller sets that header on. */
export type { ReplayResponse } from './idempotency.service';
