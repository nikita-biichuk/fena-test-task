import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from '@fena/server-core';
import { afterEach, describe, expect, it } from 'vitest';

describe('worker', () => {
  let close: (() => Promise<void>) | undefined;

  afterEach(async () => {
    await close?.();
    close = undefined;
  });

  it('boots as an application context without an HTTP server', async () => {
    const app = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
    close = () => app.close();
    expect('getHttpServer' in app).toBe(false);
  });
});
