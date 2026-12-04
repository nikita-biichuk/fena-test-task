import { registerGracefulShutdown } from '@fena/server-core';
import { createApp } from './app';

const PORT = Number(process.env['PORT'] ?? 3000);

async function bootstrap(): Promise<void> {
  const app = await createApp();
  registerGracefulShutdown(app);
  await app.listen(PORT);
}

void bootstrap();
