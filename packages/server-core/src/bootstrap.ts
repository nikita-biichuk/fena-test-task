import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { ApiConfig } from './infrastructure/config';
import { PinoAppLogger } from './infrastructure/logging';

/** Largest request body the API accepts. */
const BODY_LIMIT = '100kb';

/**
 * Options for `NestFactory.create(ApiModule, ...)`. The body parser is off here because
 * `configureApi` adds it with a size limit. `abortOnError` is off so a bad env surfaces as a
 * rejected promise that `runMain` turns into a clean non zero exit.
 */
export const API_APP_OPTIONS = {
  bodyParser: false,
  bufferLogs: true,
  abortOnError: false,
  forceCloseConnections: true,
} as const;

/** Options for `NestFactory.createApplicationContext(WorkerModule, ...)`. */
export const WORKER_APP_OPTIONS = { bufferLogs: true, abortOnError: false } as const;

/**
 * Applies the HTTP setup every API instance needs: pino as the app logger, the `/api` prefix,
 * trust proxy, Helmet, a CORS allowlist and a body size limit. Tests call it too, so they run the real setup.
 */
export function configureApi(app: NestExpressApplication): void {
  const config = app.get(ApiConfig);
  app.useLogger(app.get(PinoAppLogger));
  // Behind a load balancer `req.ip` is the balancer unless its hops are trusted (rate limiting keys on it).
  app.set('trust proxy', config.trustProxy);
  app.setGlobalPrefix('api');
  app.use(helmet());
  // The web app calls the api from its own origin with the session cookie; Retry-After must be
  // exposed or the browser hides it from the 429 handling.
  app.enableCors({
    origin: [...config.webOrigins],
    credentials: true,
    exposedHeaders: ['Retry-After'],
  });
  app.useBodyParser('json', { limit: BODY_LIMIT });
  app.useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: true });
}

/** Makes the worker log through pino. */
export function configureWorker(app: INestApplicationContext): void {
  app.useLogger(app.get(PinoAppLogger));
}

/** Runs the startup of an app. A failure (for example an invalid env) prints its message and exits with code 1. */
export function runMain(start: () => Promise<void>): void {
  start().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Startup failed.\n${message}`);
    process.exit(1);
  });
}
