import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule, registerGracefulShutdown } from '@fena/server-core';

async function bootstrap(): Promise<void> {
  // Application context: no HTTP server, no port.
  const app = await NestFactory.createApplicationContext(WorkerModule);
  registerGracefulShutdown(app);
}

void bootstrap();
