// Public surface of the config module.
/** Global module that provides the validated `AppConfig`. */
export { ConfigModule } from './config.module';
/** Validated configuration injected instead of reading `process.env`. */
export { AppConfig } from './app-config';
/** Validates an env object and returns the config, or throws a `ConfigError`. */
export { loadConfig } from './app-config';
/** Reads and validates `process.env`, for scripts that run outside Nest. */
export { loadConfigFromProcess } from './app-config';
/** Error listing every invalid or missing environment variable. */
export { ConfigError } from './app-config';
