import type { PaymentErrorCode } from '@fena-test-task/shared';
import { BadRequestError, ConflictError, UnprocessableError } from '../errors';

/** 400 `IDEMPOTENCY_KEY_REQUIRED`: the request carries no `Idempotency-Key` header. */
export class IdempotencyKeyRequiredError extends BadRequestError {
  constructor() {
    super('This request needs an Idempotency-Key header. A random UUID works.', {
      code: 'IDEMPOTENCY_KEY_REQUIRED' satisfies PaymentErrorCode,
    });
  }
}

/** 400 `IDEMPOTENCY_KEY_INVALID`: the key is not 8 to 128 letters, digits and `_ . : -`. */
export class IdempotencyKeyInvalidError extends BadRequestError {
  constructor() {
    super('The Idempotency-Key must be 8 to 128 letters, digits or the characters _ . : -', {
      code: 'IDEMPOTENCY_KEY_INVALID' satisfies PaymentErrorCode,
    });
  }
}

/** 422 `IDEMPOTENCY_KEY_REUSED`: the key was used before with a different request body. */
export class IdempotencyKeyReusedError extends UnprocessableError {
  constructor() {
    super('This Idempotency-Key was already used with a different request.', {
      code: 'IDEMPOTENCY_KEY_REUSED' satisfies PaymentErrorCode,
    });
  }
}

/** 409 `REQUEST_IN_PROGRESS`: the first request with this key is still running. */
export class RequestInProgressError extends ConflictError {
  constructor() {
    super('A request with this Idempotency-Key is still being processed. Try again shortly.', {
      code: 'REQUEST_IN_PROGRESS' satisfies PaymentErrorCode,
    });
  }
}
