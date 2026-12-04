import { registerGracefulShutdown } from '@fena-test-task/server-core';
import { createWorker } from './app';

async function bootstrap(): Promise<void> {
  const app = await createWorker();
  registerGracefulShutdown(app);
}

void bootstrap();
