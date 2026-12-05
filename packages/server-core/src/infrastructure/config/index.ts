// Public surface of the config module.
/** Global module that provides the validated config of one process (`forApi` or `forWorker`). */
export { ConfigModule } from './config.module';
/** Validated configuration both the api and the worker read (database, Redis, logging). */
export { AppConfig } from './app-config';
/** Validated configuration of the HTTP process only (port, origins, proxy, login link logging). */
export { ApiConfig } from './app-config';
/** Validated configuration of the worker only (SMTP, consumed queues). */
export { WorkerConfig } from './app-config';
/** Validated configuration of the database scripts (database and mode). */
export { CliConfig } from './app-config';
/** Validates an env object against the api schema and returns the config, or throws a `ConfigError`. */
export { loadApiConfig } from './app-config';
/** Validates an env object against the worker schema and returns the config, or throws a `ConfigError`. */
export { loadWorkerConfig } from './app-config';
/** Validates an env object against the script schema and returns the config, or throws a `ConfigError`. */
export { loadCliConfig } from './app-config';
/** Reads and validates `process.env` for a command line script, outside Nest. */
export { loadCliConfigFromProcess } from './app-config';
/** Error listing every invalid or missing environment variable. */
export { ConfigError } from './app-config';
