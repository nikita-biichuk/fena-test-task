/** Name of the header that carries the idempotency key of a request. */
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

/** How a key may look: 8 to 128 letters, digits and `_ . : -`. A random UUID fits. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,128}$/;

/** Stable error codes of every request that carries an Idempotency-Key (orders, payments, refunds). */
export const IDEMPOTENCY_ERROR_CODES = [
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_INVALID',
  'IDEMPOTENCY_KEY_REUSED',
  'REQUEST_IN_PROGRESS',
] as const;

/** One error code of the idempotency check. */
export type IdempotencyErrorCode = (typeof IDEMPOTENCY_ERROR_CODES)[number];
