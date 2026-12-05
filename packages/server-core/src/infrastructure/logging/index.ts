// Public surface of the logging module.
/** Global module: pino logger plus request ID handling. */
export { LoggingModule } from './logging.module';
/** The request ID of the current request or job, kept in AsyncLocalStorage. */
export { RequestContext } from './request-context/request-context';
/** The pino logger Nest uses as its application logger. */
export { Logger as PinoAppLogger } from 'nestjs-pino';
/** Injection token to replace the log stream, used by tests. */
export { LOG_DESTINATION } from './logging.module';
/** Replaces email addresses inside free text, for error messages that reach logs or storage. */
export { scrubEmails } from './scrub';
