import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { WORKER_APP_OPTIONS, WorkerModule, configureWorker } from '@fena-test-task/server-core';

type WorkerOptions = Parameters<typeof NestFactory.createApplicationContext>[1];

export async function createWorker(options?: WorkerOptions): Promise<INestApplicationContext> {
  // Application context: no HTTP server, no port.
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    ...WORKER_APP_OPTIONS,
    ...options,
  });
  configureWorker(app);
  return app;
}
