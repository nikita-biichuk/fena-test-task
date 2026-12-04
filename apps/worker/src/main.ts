import { registerGracefulShutdown } from '@fena/server-core';
import { createWorker } from './app';

async function bootstrap(): Promise<void> {
  const app = await createWorker();
  registerGracefulShutdown(app);
}

void bootstrap();
