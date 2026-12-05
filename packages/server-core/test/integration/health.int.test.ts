import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';

describe('health checks', () => {
  let environment: TestEnvironment;
  const apps: NestExpressApplication[] = [];

  beforeAll(async () => {
    environment = await createTestEnvironment();
  });

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
    Object.assign(process.env, environment.env);
  });

  afterAll(() => environment.cleanup());

  const start = async (override: Record<string, string> = {}) => {
    Object.assign(process.env, override);
    const app = await createApiTestApp();
    apps.push(app);
    return request(app.getHttpServer());
  };

  it('live answers 200', async () => {
    const http = await start();
    const response = await http.get('/api/health/live').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('ready answers 200 when Postgres and Redis answer', async () => {
    const http = await start();
    const response = await http.get('/api/health/ready').expect(200);
    expect(response.body).toEqual({ status: 'ok', dependencies: { postgres: 'up', redis: 'up' } });
  });

  it('ready answers 503 naming Redis when Redis does not answer, while live stays 200', async () => {
    const http = await start({ REDIS_URL: 'redis://127.0.0.1:1' });
    const response = await http.get('/api/health/ready').expect(503);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.body).toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
      detail: 'Not ready: redis unavailable.',
      dependencies: { postgres: 'up', redis: 'down' },
    });
    await http.get('/api/health/live').expect(200);
  });

  it('ready answers 503 naming Postgres when Postgres does not answer', async () => {
    const http = await start({
      DATABASE_URL: 'postgres://fena_test_task:fena_test_task@127.0.0.1:1/fena_test_task',
    });
    const response = await http.get('/api/health/ready').expect(503);
    expect(response.body).toMatchObject({
      detail: 'Not ready: postgres unavailable.',
      dependencies: { postgres: 'down', redis: 'up' },
    });
  });

  it('names both when both are down', async () => {
    const http = await start({
      DATABASE_URL: 'postgres://fena_test_task:fena_test_task@127.0.0.1:1/fena_test_task',
      REDIS_URL: 'redis://127.0.0.1:1',
    });
    const response = await http.get('/api/health/ready').expect(503);
    expect(response.body.detail).toBe('Not ready: postgres, redis unavailable.');
  });
});
