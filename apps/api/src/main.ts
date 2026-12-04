import { createApp } from './app';

const PORT = Number(process.env['PORT'] ?? 3000);

async function bootstrap(): Promise<void> {
  const app = await createApp();

  // Exit with code 0 after a clean close. Nest's own shutdown hooks re-raise the signal instead.
  const shutdown = (): void => {
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  await app.listen(PORT);
}

void bootstrap();
