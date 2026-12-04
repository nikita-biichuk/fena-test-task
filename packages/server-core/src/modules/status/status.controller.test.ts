import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusController } from './status.controller';
import { StatusModule } from './status.module';
import { StatusService } from './status.service';

describe('Nest dependency injection by class type', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.close();
    app = undefined;
  });

  it('injects the service into the controller without an explicit token', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [StatusModule] }).compile();
    expect(moduleRef.get(StatusController)['statusService']).toBeInstanceOf(StatusService);
  });

  it('returns a value produced by the injected service', async () => {
    // If decorator metadata were dropped, the service would be undefined and this request would fail.
    vi.spyOn(StatusService.prototype, 'getStatus').mockReturnValue({
      name: 'from-service',
      status: 'ok',
    });
    const moduleRef = await Test.createTestingModule({ imports: [StatusModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();

    const response = await request(app.getHttpServer()).get('/').expect(200);
    expect(response.body).toEqual({ name: 'from-service', status: 'ok' });
  });
});
