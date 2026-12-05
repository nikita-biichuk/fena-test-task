import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { createWorker } from './app';

describe('worker', () => {
  let close: (() => Promise<void>) | undefined;

  beforeEach(() => {
    Object.assign(process.env, inject('infra').appEnv.worker);
  });

  afterEach(async () => {
    await close?.();
    close = undefined;
  });

  it('boots as an application context without an HTTP server, with no PORT and no WEB_ORIGIN', async () => {
    expect(inject('infra').appEnv.worker).not.toHaveProperty('PORT');
    expect(inject('infra').appEnv.worker).not.toHaveProperty('WEB_ORIGIN');
    const app = await createWorker({ logger: false });
    close = () => app.close();
    expect('getHttpServer' in app).toBe(false);
  });
});
