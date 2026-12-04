import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '@fena/server-core';

async function bootstrap(): Promise<void> {
  // Application context: no HTTP server, no port.
  const app = await NestFactory.createApplicationContext(WorkerModule);

  const shutdown = (): void => {
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

void bootstrap();
