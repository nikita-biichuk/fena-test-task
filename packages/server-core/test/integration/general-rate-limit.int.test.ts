import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Redis } from 'ioredis';
import supertest from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { problemDetailsSchema } from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { REDIS_CLIENT } from '../../src/infrastructure/redis';
import {
  DEFAULT_GENERAL_RATE_LIMITS,
  GENERAL_RATE_LIMITS,
  type GeneralRateLimits,
} from '../../src/infrastructure/security';
import { seedSettings } from '../../src/modules/settings';

const SMALL: GeneralRateLimits = { reads: 5, writes: 3, windowMs: 60_000 };

describe('the general rate limit of every API route', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let other: NestExpressApplication;
  let shop: ShopHarness;
  let otherShop: ShopHarness;

  const withLimits = (limits: GeneralRateLimits) =>
    createApiTestApp({
      customize: (builder) => builder.overrideProvider(GENERAL_RATE_LIMITS).useValue(limits),
    });

  /** A client address nobody used yet (the app trusts `X-Forwarded-For` here). */
  const read = (target: ShopHarness, ip: string, path = '/api/products', cookie?: string) => {
    const request = target.http().get(path).set('X-Forwarded-For', ip);
    return cookie ? request.set('Cookie', cookie) : request;
  };
  const write = (target: ShopHarness, ip: string, cookie?: string) => {
    const request = target.http().delete('/api/auth/session').set('X-Forwarded-For', ip);
    return cookie ? request.set('Cookie', cookie) : request;
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await withLimits(SMALL);
    other = await withLimits(SMALL);
    shop = createShopHarness(api);
    otherShop = createShopHarness(other);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
  });

  afterAll(async () => {
    await other.close();
    await api.close();
    await environment.cleanup();
  });

  it('is 300 reads and 60 writes a minute in production', () => {
    expect(DEFAULT_GENERAL_RATE_LIMITS).toEqual({ reads: 300, writes: 60, windowMs: 60_000 });
  });

  it('allows the read limit, then answers 429 problem details with Retry-After', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < SMALL.reads; n += 1) await read(shop, ip).expect(200);
    const limited = await read(shop, ip).expect(429);
    expect(limited.headers['content-type']).toContain('application/problem+json');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(problemDetailsSchema.parse(limited.body)).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      detail: 'Too many requests, try again in a moment.',
    });
    // Another address is another client.
    await read(shop, shop.freshIp()).expect(200);
  });

  it('counts HEAD as a read and every other method as a write, each with its own budget', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < SMALL.reads; n += 1) await read(shop, ip).expect(200);
    // The reads are used up, HEAD is a read too.
    await supertest(api.getHttpServer())
      .head('/api/products')
      .set('X-Forwarded-For', ip)
      .expect(429);
    // Writes have their own budget.
    for (let n = 0; n < SMALL.writes; n += 1) await write(shop, ip).expect(204);
    const limited = await write(shop, ip).expect(429);
    expect(limited.body).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    // And a write does not eat the read budget of another client.
    await read(shop, shop.freshIp()).expect(200);
  });

  it('counts a session as one client wherever it connects from, and counts admins too', async () => {
    const customer = await shop.newCustomer('GB');
    const cookie = await shop.sessionCookie('customer', customer.id);
    for (let n = 0; n < SMALL.reads; n += 1) {
      await read(shop, shop.freshIp(), '/api/orders', cookie).expect(200);
    }
    // A sixth read from yet another address is still the same session.
    await read(shop, shop.freshIp(), '/api/orders', cookie).expect(429);
    // A visitor on one of those addresses has a counter of their own, and so has another session.
    const anotherCookie = await shop.sessionCookie('customer', (await shop.newCustomer('GB')).id);
    await read(shop, shop.freshIp(), '/api/orders', anotherCookie).expect(200);

    const adminIp = shop.freshIp();
    const admin = await shop.adminSession();
    for (let n = 0; n < SMALL.reads; n += 1) {
      await read(shop, adminIp, '/api/admin/dashboard', admin.cookie).expect(200);
    }
    await read(shop, shop.freshIp(), '/api/admin/dashboard', admin.cookie).expect(429);
  });

  it('counts the address, not the cookie, when the cookie names no live session', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < SMALL.reads; n += 1) {
      await read(shop, ip, '/api/products', `fena-test-task-session=${randomUUID()}`).expect(200);
    }
    // A new made up cookie does not buy a new budget.
    await read(shop, ip, '/api/products', `fena-test-task-session=${randomUUID()}`).expect(429);
    await read(shop, ip).expect(429);
  });

  it('never limits the health checks, even for a client that is over its limit', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < SMALL.reads; n += 1) await read(shop, ip).expect(200);
    await read(shop, ip).expect(429);
    for (let n = 0; n < SMALL.reads * 3; n += 1) {
      await read(shop, ip, '/api/health/live').expect(200);
    }
    await read(shop, ip, '/api/health/ready').expect(200);
  });

  it('shares the counter between API instances through Redis', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < 3; n += 1) await read(shop, ip).expect(200);
    for (let n = 0; n < 2; n += 1) await read(otherShop, ip).expect(200);
    await read(shop, ip).expect(429);
    await read(otherShop, ip).expect(429);
  });

  it('lets a request through when Redis fails (fail open)', async () => {
    const ip = shop.freshIp();
    for (let n = 0; n < SMALL.reads; n += 1) await read(shop, ip).expect(200);
    await read(shop, ip).expect(429);
    const redis = api.get<Redis>(REDIS_CLIENT);
    const failing = vi.spyOn(redis, 'eval').mockRejectedValue(new Error('redis is down'));
    try {
      await read(shop, ip).expect(200);
    } finally {
      failing.mockRestore();
    }
    await read(shop, ip).expect(429);
  });

  it('leaves the stricter limit of a route on top of it', async () => {
    const roomy = await withLimits({ reads: 1000, writes: 1000, windowMs: 60_000 });
    try {
      const roomyShop = createShopHarness(roomy);
      const ip = roomyShop.freshIp();
      const session = () =>
        roomyShop
          .http()
          .post('/api/auth/customer/session')
          .set('X-Forwarded-For', ip)
          .send({ token: 'x'.repeat(40) });
      // 30 a minute per address on the session routes (`@Throttle`), whatever the general limit is.
      for (let n = 0; n < 30; n += 1) await session().expect((response) => response.status !== 429);
      const limited = await session().expect(429);
      expect(limited.headers['retry-after']).toBeTruthy();
    } finally {
      await roomy.close();
    }
  });
});
