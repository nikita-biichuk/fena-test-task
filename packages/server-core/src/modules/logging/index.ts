// Public surface of the logging module.
/** Global module: pino logger plus request ID handling. */
export { LoggingModule } from './logging.module';
/** The request ID of the current request or job, kept in AsyncLocalStorage. */
export { RequestContext } from './request-context';
/** Settles the request ID of one request and sets the response header. */
export { ensureRequestId } from './request-id';
/** Name of the request ID header. */
export { REQUEST_ID_HEADER } from './request-id';
/** True when an incoming request ID is safe to reuse. */
export { isValidRequestId } from './request-id';
/** Pino redact paths for emails, tokens and cookies. */
export { REDACT_PATHS } from './logger-options';
/** Builds the nestjs-pino options from the config. */
export { buildLoggerParams } from './logger-options';
/** The pino logger Nest uses as its application logger. */
export { Logger } from 'nestjs-pino';
/** Injection token to replace the log stream, used by tests. */
export { LOG_DESTINATION } from './logging.module';
/** Replaces email addresses inside free text, for error messages that reach logs or storage. */
export { scrubEmails } from './scrub';
