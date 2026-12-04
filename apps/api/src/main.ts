import { AppConfig, registerGracefulShutdown, runMain } from '@fena-test-task/server-core';
import { createApp } from './app';

runMain(async () => {
  const app = await createApp();
  registerGracefulShutdown(app);
  await app.listen(app.get(AppConfig).port);
});
