// Public entry of server-core. Apps import only from here.
/** Root module of the HTTP process. */
export { ApiModule } from './roots/api.module';
/** Root module of the worker process. */
export { WorkerModule } from './roots/worker.module';
/** Closes an app on SIGTERM or SIGINT and exits cleanly. */
export { registerGracefulShutdown } from './shutdown';
/** Options for creating the API application. */
export { API_APP_OPTIONS } from './bootstrap';
/** Options for creating the worker application context. */
export { WORKER_APP_OPTIONS } from './bootstrap';
/** Applies the HTTP setup (logger, prefix, Helmet, CORS, body limit) to the API app. */
export { configureApi } from './bootstrap';
/** Makes the worker log through pino. */
export { configureWorker } from './bootstrap';
/** Runs an app's startup and exits with code 1 and a message if it fails. */
export { runMain } from './bootstrap';
/** Validated configuration both apps share, so they never read `process.env`. */
export { AppConfig } from './infrastructure/config';
/** Validated configuration of the HTTP process (port, origins), so the api never reads `process.env`. */
export { ApiConfig } from './infrastructure/config';
