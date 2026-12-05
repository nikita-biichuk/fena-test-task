import type { ProblemFieldError } from '@fena-test-task/shared';

/** Optional details of a domain error: a more specific code and extra fields for the response. */
export interface DomainErrorOptions {
  /** A stable code more specific than the default of the error class, such as `OUT_OF_STOCK`. */
  code?: string;
  /** Extra members merged into the problem details body. Never put secrets here. */
  extensions?: Record<string, unknown>;
}

/**
 * Base class of every error a service throws on purpose. One exception filter turns it into
 * an `application/problem+json` response with `code` and `status`, so controllers never build
 * error bodies by hand.
 */
export class DomainError extends Error {
  readonly code: string;
  readonly extensions: Record<string, unknown>;

  constructor(
    message: string,
    readonly status: number,
    code: string,
    options: DomainErrorOptions = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.code = options.code ?? code;
    this.extensions = options.extensions ?? {};
  }
}

/** 400: the request is malformed in a way no field list describes. */
export class BadRequestError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 400, 'BAD_REQUEST', options);
  }
}

/** 400: one or more fields are invalid. Carries the list of field paths and messages. */
export class ValidationError extends DomainError {
  constructor(
    readonly errors: ProblemFieldError[],
    message = 'The request has invalid fields.',
  ) {
    super(message, 400, 'VALIDATION_FAILED');
  }
}

/** 400 `INVALID_CURSOR`: a list cursor is malformed, tampered with, or belongs to another sort or filter. */
export class InvalidCursorError extends DomainError {
  constructor(message = 'The cursor is not valid for this list. Start again from the first page.') {
    super(message, 400, 'INVALID_CURSOR');
  }
}

/** 401: the caller is not logged in. */
export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication is required.', options?: DomainErrorOptions) {
    super(message, 401, 'UNAUTHORIZED', options);
  }
}

/** 403: the caller is known but not allowed. */
export class ForbiddenError extends DomainError {
  constructor(message = 'You are not allowed to do this.', options?: DomainErrorOptions) {
    super(message, 403, 'FORBIDDEN', options);
  }
}

/** 404: the thing does not exist, or the caller may not know it exists. */
export class NotFoundError extends DomainError {
  constructor(message = 'Not found.', options?: DomainErrorOptions) {
    super(message, 404, 'NOT_FOUND', options);
  }
}

/** 409: the request conflicts with the current state. */
export class ConflictError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 409, 'CONFLICT', options);
  }
}

/** 422: the request is well formed but breaks a business rule. */
export class UnprocessableError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 422, 'UNPROCESSABLE', options);
  }
}

/** 429: the caller sent too many requests. The response carries a `Retry-After` header. */
export class RateLimitedError extends DomainError {
  constructor(
    message: string,
    /** Whole seconds until the caller may try again. */
    readonly retryAfterSeconds: number,
    options?: DomainErrorOptions,
  ) {
    super(message, 429, 'RATE_LIMITED', options);
  }
}

/** 503: a dependency such as Postgres or Redis is not answering. */
export class DependencyUnavailableError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 503, 'DEPENDENCY_UNAVAILABLE', options);
  }
}
