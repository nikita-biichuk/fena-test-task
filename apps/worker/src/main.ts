import { registerGracefulShutdown, runMain } from '@fena-test-task/server-core';
import { createWorker } from './app';

runMain(async () => {
  const app = await createWorker();
  registerGracefulShutdown(app);
});
