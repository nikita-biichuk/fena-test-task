// Public surface of the errors module: typed domain errors and the module that formats them.
/** Module that registers the problem details filter and the zod validation pipe. */
export { ErrorsModule } from './errors.module';
/** Base class of every error a service throws on purpose. */
export { DomainError } from './domain-errors';
/** Options of a domain error: a specific code and extra response fields. */
export type { DomainErrorOptions } from './domain-errors';
/** 400 with no field list. */
export { BadRequestError } from './domain-errors';
/** 400 with a list of invalid fields. */
export { ValidationError } from './domain-errors';
/** 401, the caller is not logged in. */
export { UnauthorizedError } from './domain-errors';
/** 403, the caller is not allowed. */
export { ForbiddenError } from './domain-errors';
/** 404, not found. */
export { NotFoundError } from './domain-errors';
/** 409, conflicts with the current state. */
export { ConflictError } from './domain-errors';
/** 422, breaks a business rule. */
export { UnprocessableError } from './domain-errors';
/** 429, too many requests, with a `Retry-After` header. */
export { RateLimitedError } from './domain-errors';

/** 503, a dependency is down. */
export { DependencyUnavailableError } from './domain-errors';
/** Maps the issues of a zod error to the field errors of a problem details body. */
export { zodFieldErrors } from './zod-field-errors';
