import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplicationContext } from '@nestjs/common';
import { WorkerModule } from '@fena-test-task/server-core';

type WorkerOptions = Parameters<typeof NestFactory.createApplicationContext>[1];

export function createWorker(options?: WorkerOptions): Promise<INestApplicationContext> {
  // Application context: no HTTP server, no port.
  return NestFactory.createApplicationContext(WorkerModule, options);
}
