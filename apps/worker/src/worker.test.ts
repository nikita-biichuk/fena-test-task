import { afterEach, describe, expect, it } from 'vitest';
import { createWorker } from './app';

describe('worker', () => {
  let close: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await close?.();
    close = undefined;
  });

  it('boots as an application context without an HTTP server', async () => {
    const app = await createWorker({ logger: false });
    close = () => app.close();
    expect('getHttpServer' in app).toBe(false);
  });
});
