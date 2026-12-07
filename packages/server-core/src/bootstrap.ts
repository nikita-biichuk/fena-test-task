import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { ApiConfig } from './infrastructure/config';
import { PinoAppLogger } from './infrastructure/logging';

const BODY_LIMIT = '100kb';

export const API_APP_OPTIONS = {
  // `configureApi` adds the body parser itself, with a size limit.
  bodyParser: false,
  bufferLogs: true,
  // A bad env then rejects the promise, and `runMain` turns it into a clean non zero exit.
  abortOnError: false,
  forceCloseConnections: true,
} as const;

export const WORKER_APP_OPTIONS = { bufferLogs: true, abortOnError: false } as const;

export function configureApi(app: NestExpressApplication): void {
  const config = app.get(ApiConfig);
  app.useLogger(app.get(PinoAppLogger));
  // Behind a load balancer `req.ip` is the balancer unless its hops are trusted.
  app.set('trust proxy', config.trustProxy);
  app.setGlobalPrefix('api');
  // HSTS on a plain http dev server is ignored by browsers and only misleads a reader of the headers.
  app.use(helmet({ hsts: config.nodeEnv !== 'development' }));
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

export function configureWorker(app: INestApplicationContext): void {
  app.useLogger(app.get(PinoAppLogger));
}

export function runMain(start: () => Promise<void>): void {
  start().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Startup failed.\n${message}`);
    process.exit(1);
  });
}
