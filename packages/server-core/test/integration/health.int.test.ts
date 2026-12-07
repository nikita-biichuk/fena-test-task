import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApiTestApp, createWorkerTestApp } from '../helpers/app';
import { createPool, readJournal } from '../../src/infrastructure/database';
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
    expect(response.body).toEqual({
      status: 'ok',
      dependencies: { postgres: 'up', redis: 'up', migrations: 'up' },
    });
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

  describe('migrations', () => {
    const latest = readJournal().at(-1);

    // Takes the newest migration out of the bookkeeping table, as a database that never got it would be.
    const forget = async () => {
      const pool = createPool(environment.databaseUrl, 1);
      const { rows } = await pool.query(
        'delete from drizzle.__drizzle_migrations where created_at = $1 returning hash',
        [latest?.when],
      );
      return {
        restore: async () => {
          await pool.query(
            'insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)',
            [rows[0].hash, latest?.when],
          );
          await pool.end();
        },
      };
    };

    it('ready answers 503 naming the migrations once the schema is behind, while live stays 200', async () => {
      const http = await start();
      const behind = await forget();
      try {
        const response = await http.get('/api/health/ready').expect(503);
        expect(response.body).toMatchObject({
          detail: 'Not ready: migrations unavailable.',
          dependencies: { postgres: 'up', redis: 'up', migrations: 'down' },
        });
        await http.get('/api/health/live').expect(200);
      } finally {
        await behind.restore();
      }
      await http.get('/api/health/ready').expect(200);
    });

    it('the api and the worker refuse to start and name the missing migration', async () => {
      const behind = await forget();
      try {
        await expect(createApiTestApp()).rejects.toThrow(
          new RegExp(`missing 1 migration\\(s\\): ${latest?.tag}.*pnpm db:migrate`),
        );
        await expect(createWorkerTestApp()).rejects.toThrow(/missing 1 migration/);
      } finally {
        await behind.restore();
      }
    });
  });

  describe('worker heartbeat', () => {
    it('worker answers 503 without a worker, 200 while one runs and 503 again once it stops', async () => {
      const http = await start();
      const none = await http.get('/api/health/worker').expect(503);
      expect(none.body).toMatchObject({
        code: 'DEPENDENCY_UNAVAILABLE',
        detail: 'No worker heartbeat in the last 30 seconds.',
      });

      const worker = await createWorkerTestApp();
      const running = await http.get('/api/health/worker').expect(200);
      expect(running.body).toEqual({ status: 'ok', workers: 1 });
      // The probe is not part of readiness: an api is ready without a worker.
      await http.get('/api/health/live').expect(200);

      await worker.close();
      await http.get('/api/health/worker').expect(503);
    });
  });
});
