import 'reflect-metadata';
import { Body, Controller, Get, HttpCode, Logger, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { problemDetailsSchema } from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { browserRequest } from '../helpers/http';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { captureLogLines } from '../helpers/log-capture';
import { ConflictError, NotFoundError } from '../../src/infrastructure/errors';
import { LOG_DESTINATION } from '../../src/infrastructure/logging';

class CreateThingDto extends createZodDto(
  z.object({
    name: z.string().min(2),
    quantity: z.number().int().min(1),
    nested: z.object({ code: z.string() }),
  }),
) {}

@Controller('probe')
class ProbeController {
  private readonly logger = new Logger('Probe');

  @Post('things')
  @HttpCode(201)
  create(@Body() body: CreateThingDto) {
    return { ok: true, name: body.name };
  }

  @Get('boom')
  boom(): never {
    throw new Error('secret internal message with /path/to/file.ts');
  }

  @Get('conflict')
  conflict(): never {
    throw new ConflictError('Product Sofa is out of stock.', {
      code: 'OUT_OF_STOCK',
      extensions: { productId: 'p1' },
    });
  }

  @Get('missing')
  missing(): never {
    throw new NotFoundError('Order not found.');
  }

  @Get('upstream')
  upstream(): never {
    // What an HTTP client of a future provider call throws: a 4xx status that is not ours to pass on.
    throw Object.assign(new Error('provider said no'), { status: 404 });
  }

  @Get('log')
  log() {
    this.logger.log('probe handler ran');
    return { ok: true };
  }

  @Get('limited')
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  limited() {
    return { ok: true };
  }

  @Get('limited-by-ip')
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  limitedByIp() {
    return { ok: true };
  }

  @Post('echo')
  echo(@Body() body: unknown) {
    return { body };
  }
}

describe('HTTP behaviour of the API', () => {
  let environment: TestEnvironment;
  let app: NestExpressApplication;
  const { destination, lines: logLines } = captureLogLines();

  beforeAll(async () => {
    environment = await createTestEnvironment({ LOG_LEVEL: 'info' });
    app = await createApiTestApp({
      extra: { controllers: [ProbeController] },
      customize: (builder) => builder.overrideProvider(LOG_DESTINATION).useValue(destination),
    });
  });

  afterAll(async () => {
    await app.close();
    await environment.cleanup();
  });

  const http = () => browserRequest(app.getHttpServer());

  describe('request ids (AC-3)', () => {
    it('adds a generated x-request-id to every response, success or failure', async () => {
      const ok = await http().get('/api/health/live').expect(200);
      expect(ok.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      const failed = await http().get('/api/probe/missing').expect(404);
      expect(failed.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(failed.headers['x-request-id']).not.toBe(ok.headers['x-request-id']);
    });

    it('reuses a valid incoming id and replaces an invalid one', async () => {
      const reused = await http()
        .get('/api/health/live')
        .set('x-request-id', 'client-req-0001')
        .expect(200);
      expect(reused.headers['x-request-id']).toBe('client-req-0001');

      const replaced = await http()
        .get('/api/health/live')
        .set('x-request-id', 'bad id!')
        .expect(200);
      expect(replaced.headers['x-request-id']).not.toBe('bad id!');
      expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('puts the id on the log lines of that request, as JSON', async () => {
      await http().get('/api/probe/log').set('x-request-id', 'client-req-logs-1').expect(200);
      await new Promise((resolve) => setTimeout(resolve, 100));
      const own = logLines.filter((line) => line['requestId'] === 'client-req-logs-1');
      expect(own.map((line) => line['msg'])).toEqual(
        expect.arrayContaining(['probe handler ran', 'request completed']),
      );
      expect(logLines.every((line) => typeof line['level'] === 'number')).toBe(true);
    });

    it('does not log cookies, query strings or emails', async () => {
      await http()
        .get('/api/probe/log?token=super-secret&email=leak@example.com')
        .set('cookie', 'session=top-secret-cookie')
        .set('authorization', 'Bearer top-secret-bearer')
        .expect(200);
      await new Promise((resolve) => setTimeout(resolve, 100));
      const all = JSON.stringify(logLines);
      expect(all).not.toMatch(/super-secret|leak@example\.com|top-secret/);
    });
  });

  describe('error format (AC-4)', () => {
    it('answers a zod validation failure with 400 and a field list', async () => {
      const response = await http()
        .post('/api/probe/things')
        .send({ name: 'x', quantity: 0, nested: {} })
        .expect(400);
      expect(response.headers['content-type']).toContain('application/problem+json');
      const problem = problemDetailsSchema.parse(response.body);
      expect(problem).toMatchObject({
        status: 400,
        code: 'VALIDATION_FAILED',
        title: 'Bad Request',
      });
      expect(problem.requestId).toBe(response.headers['x-request-id']);
      expect(problem.errors).toEqual(
        expect.arrayContaining([
          { path: 'name', message: expect.any(String) },
          { path: 'quantity', message: expect.any(String) },
          { path: 'nested.code', message: expect.any(String) },
        ]),
      );
    });

    it('answers a typed domain error with its status, a stable code and extensions', async () => {
      const response = await http().get('/api/probe/conflict').expect(409);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.body).toMatchObject({
        type: 'urn:fena-test-task:problem:out-of-stock',
        title: 'Conflict',
        status: 409,
        detail: 'Product Sofa is out of stock.',
        code: 'OUT_OF_STOCK',
        productId: 'p1',
      });
    });

    it('answers an unexpected error with 500 and leaks no stack or internal message', async () => {
      const response = await http().get('/api/probe/boom').expect(500);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.body).toMatchObject({
        status: 500,
        code: 'INTERNAL_ERROR',
        detail: 'An unexpected error occurred.',
      });
      const text = JSON.stringify(response.body);
      expect(text).not.toMatch(/secret internal|\.ts|at Object|stack/i);
    });

    it('answers a 4xx status thrown by the app itself with 500, not that status', async () => {
      const response = await http().get('/api/probe/upstream').expect(500);
      expect(response.body).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    });

    it('answers an unknown route, a bad JSON body and an oversized body in the same shape', async () => {
      const unknown = await http().get('/api/nope').expect(404);
      expect(unknown.body).toMatchObject({ status: 404, code: 'NOT_FOUND' });

      const malformed = await http()
        .post('/api/probe/echo')
        .set('content-type', 'application/json')
        .send('{"broken":')
        .expect(400);
      expect(malformed.headers['content-type']).toContain('application/problem+json');
      expect(malformed.body).toMatchObject({ status: 400, code: 'BAD_REQUEST' });

      const huge = await http()
        .post('/api/probe/echo')
        .send({ data: 'x'.repeat(200_000) })
        .expect(413);
      expect(huge.headers['content-type']).toContain('application/problem+json');
      expect(huge.body).toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
    });
  });

  describe('protection', () => {
    it('answers a rate limited request with 429 problem details and Retry-After', async () => {
      await http().get('/api/probe/limited').expect(200);
      await http().get('/api/probe/limited').expect(200);
      const limited = await http().get('/api/probe/limited').expect(429);
      expect(limited.headers['content-type']).toContain('application/problem+json');
      expect(limited.headers['retry-after']).toBeTruthy();
      expect(limited.body).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    });

    it('rate limits by the connecting address when no proxy is trusted', async () => {
      await http()
        .get('/api/probe/limited-by-ip')
        .set('x-forwarded-for', '203.0.113.1')
        .expect(200);
      await http()
        .get('/api/probe/limited-by-ip')
        .set('x-forwarded-for', '203.0.113.2')
        .expect(429);
    });

    it('rate limits by the client address behind a trusted proxy (TRUST_PROXY=1)', async () => {
      process.env['TRUST_PROXY'] = '1';
      const proxied = await createApiTestApp({ extra: { controllers: [ProbeController] } });
      delete process.env['TRUST_PROXY'];
      try {
        const call = (ip: string) =>
          request(proxied.getHttpServer())
            .get('/api/probe/limited-by-ip')
            .set('x-forwarded-for', ip);
        await call('198.51.100.1').expect(200);
        await call('198.51.100.2').expect(200);
        await call('198.51.100.1').expect(429);
      } finally {
        await proxied.close();
      }
    });

    describe('a state changing request with a session cookie and no Origin', () => {
      const withCookie = () =>
        request(app.getHttpServer())
          .post('/api/probe/echo')
          .set('Cookie', 'fena-test-task-session=abc');

      it('is refused when nothing shows it comes from our app', async () => {
        const refused = await withCookie().send({}).expect(403);
        expect(refused.body).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
        await withCookie().set('Sec-Fetch-Site', 'cross-site').send({}).expect(403);
        await withCookie().set('Sec-Fetch-Site', 'same-site').send({}).expect(403);
        await withCookie().set('Referer', 'https://evil.test/page').send({}).expect(403);
        await withCookie().set('Referer', 'not a url').send({}).expect(403);
      });

      it('passes with Sec-Fetch-Site same-origin or none, or a Referer of an allowed origin', async () => {
        await withCookie().set('Sec-Fetch-Site', 'same-origin').send({}).expect(201);
        await withCookie().set('Sec-Fetch-Site', 'none').send({}).expect(201);
        await withCookie().set('Referer', 'http://localhost:5173/checkout').send({}).expect(201);
      });

      it('leaves a request with no session cookie alone, and a read with one', async () => {
        await request(app.getHttpServer()).post('/api/probe/echo').send({}).expect(201);
        await request(app.getHttpServer())
          .post('/api/probe/echo')
          .set('Cookie', 'theme=dark')
          .send({})
          .expect(201);
        await request(app.getHttpServer())
          .get('/api/probe/log')
          .set('Cookie', 'fena-test-task-session=abc')
          .expect(200);
      });
    });

    it('refuses a state changing request from another origin, and allows ours and non browsers', async () => {
      const refused = await http()
        .post('/api/probe/echo')
        .set('origin', 'https://evil.test')
        .send({})
        .expect(403);
      expect(refused.body).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
      await http()
        .post('/api/probe/echo')
        .set('origin', 'http://localhost:5173')
        .send({})
        .expect(201);
      await http().post('/api/probe/echo').send({}).expect(201);
      // Reads are never blocked by the origin check.
      await http().get('/api/probe/log').set('origin', 'https://evil.test').expect(200);
    });

    it('sets security headers and a CORS allowlist', async () => {
      const response = await http().get('/api/health/live').set('origin', 'http://localhost:5173');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(response.headers['access-control-allow-credentials']).toBe('true');
      expect(response.headers['access-control-expose-headers']).toBe('Retry-After');

      const other = await http().get('/api/health/live').set('origin', 'https://evil.test');
      expect(other.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('serves everything under /api only', async () => {
      await http().get('/health/live').expect(404);
      await http().get('/api/health/live').expect(200);
    });
  });
});
