import 'reflect-metadata';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './app';

describe('api', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    Object.assign(process.env, inject('infra').appEnv.api);
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the API under /api with a request id', async () => {
    const response = await request(app.getHttpServer()).get('/api/health/live').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('does not serve anything outside /api', async () => {
    const response = await request(app.getHttpServer()).get('/').expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });
});
