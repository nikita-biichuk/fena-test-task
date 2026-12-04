// Public surface of the idempotency module.
/** Idempotency module, loaded by the api and the worker. */
export { IdempotencyModule } from './idempotency.module';
/** Makes an endpoint safe to retry: claims keys, replays responses, refuses reuse. */
export { IdempotencyService } from './idempotency.service';
/** The answer of `execute`, with a flag for a stored response. */
export type { IdempotentResult } from './idempotency.service';
