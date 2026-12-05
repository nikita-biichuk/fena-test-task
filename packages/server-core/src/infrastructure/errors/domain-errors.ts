import type { ProblemFieldError } from '@fena-test-task/shared';

interface DomainErrorOptions {
  code?: string;
  /** Never put secrets here. */
  extensions?: Record<string, unknown>;
  /** Failed fields, for an error the form can show beside the field. */
  errors?: ProblemFieldError[];
}

/** Base of the typed errors; one exception filter turns it into `application/problem+json`. */
export class DomainError extends Error {
  readonly code: string;
  readonly extensions: Record<string, unknown>;
  readonly errors: ProblemFieldError[] | undefined;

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
    this.errors = options.errors;
  }
}

export class BadRequestError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 400, 'BAD_REQUEST', options);
  }
}

export class ValidationError extends DomainError {
  constructor(errors: ProblemFieldError[], message = 'The request has invalid fields.') {
    super(message, 400, 'VALIDATION_FAILED', { errors });
  }
}

export class InvalidCursorError extends DomainError {
  constructor(message = 'The cursor is not valid for this list. Start again from the first page.') {
    super(message, 400, 'INVALID_CURSOR');
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication is required.', options?: DomainErrorOptions) {
    super(message, 401, 'UNAUTHORIZED', options);
  }
}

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

export class ConflictError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 409, 'CONFLICT', options);
  }
}

export class UnprocessableError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 422, 'UNPROCESSABLE', options);
  }
}

export class RateLimitedError extends DomainError {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
    options?: DomainErrorOptions,
  ) {
    super(message, 429, 'RATE_LIMITED', options);
  }
}

export class DependencyUnavailableError extends DomainError {
  constructor(message: string, options?: DomainErrorOptions) {
    super(message, 503, 'DEPENDENCY_UNAVAILABLE', options);
  }
}
