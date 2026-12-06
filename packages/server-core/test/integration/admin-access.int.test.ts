import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { RequestMethod } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { problemDetailsSchema } from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { AdminGuard } from '../../src/modules/auth';
import { createDatabase } from '../../src/infrastructure/database';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { seedSettings } from '../../src/modules/settings';

type Handler = (...args: never[]) => unknown;
type Controller = { prototype: Record<string, Handler> } & Handler;

const METHODS: Record<number, string> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
  [RequestMethod.ALL]: 'ALL',
};

/** Every route of every admin controller, read from the running app's controller metadata. */
function discoverAdminRoutes(api: NestExpressApplication) {
  const routes: { method: string; path: string; controller: Controller }[] = [];
  for (const wrapper of api.get(DiscoveryService).getControllers()) {
    const controller = wrapper.metatype as Controller | null;
    if (!controller) continue;
    const base = String(Reflect.getMetadata('path', controller) ?? '');
    if (!base.startsWith('admin')) continue;
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = controller.prototype[name] as Handler;
      const method = Reflect.getMetadata('method', handler) as number | undefined;
      if (method === undefined) continue;
      const own = Reflect.getMetadata('path', handler) as string | string[];
      for (const path of [own].flat()) {
        routes.push({
          method: METHODS[method] as string,
          path: `/api/${base}${path && path !== '/' ? `/${path}` : ''}`,
          controller,
        });
      }
    }
  }
  return routes;
}

describe('every admin endpoint needs an admin session, and Bull Board too', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let customerCookie: string;

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp({ extra: { imports: [DiscoveryModule] } });
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    adminCookie = (await shop.adminSession()).cookie;
    customerCookie = await shop.sessionCookie('customer', (await shop.newCustomer()).id);
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  const call = (method: string, path: string, cookie?: string) => {
    const concrete = path.replaceAll(/:\w+/g, randomUUID()).replace('*path', 'api/queues');
    const verb = (method === 'ALL' ? 'get' : method.toLowerCase()) as
      'get' | 'post' | 'put' | 'patch';
    const test = shop.http()[verb](concrete).set('X-Forwarded-For', shop.freshIp());
    return (cookie ? test.set('Cookie', cookie) : test).send(verb === 'get' ? undefined : {});
  };

  it('puts the admin guard on every controller under /admin', () => {
    const routes = discoverAdminRoutes(api);
    expect(routes.length).toBeGreaterThanOrEqual(30);
    for (const controller of new Set(routes.map((route) => route.controller))) {
      expect(Reflect.getMetadata('__guards__', controller), controller.name).toContain(AdminGuard);
    }
  });

  it('answers 401 without a session and 403 to a customer, on every admin route', async () => {
    const routes = discoverAdminRoutes(api);
    // Every route the app serves is covered by this loop, because the list is read from the app itself.
    for (const route of routes) {
      const label = `${route.method} ${route.path}`;
      const anonymous = await call(route.method, route.path);
      expect(anonymous.status, `${label} without a session`).toBe(401);
      expect(problemDetailsSchema.parse(anonymous.body).code).toBe('UNAUTHORIZED');
      const customer = await call(route.method, route.path, customerCookie);
      expect(customer.status, `${label} as a customer`).toBe(403);
      expect(problemDetailsSchema.parse(customer.body).code).toBe('FORBIDDEN');
    }
  });

  it('lets an admin reach every read route', async () => {
    const reads = discoverAdminRoutes(api).filter(
      (route) =>
        route.method === 'GET' && !route.path.includes(':') && !route.path.includes('queues'),
    );
    expect(reads.map((route) => route.path)).toEqual(
      expect.arrayContaining([
        '/api/admin/dashboard',
        '/api/admin/orders',
        '/api/admin/transactions',
        '/api/admin/emails',
        '/api/admin/settings',
        '/api/admin/templates',
        '/api/admin/customers',
        '/api/admin/products',
        '/api/admin/coupons',
        '/api/admin/audit',
        '/api/admin/refunds',
      ]),
    );
    for (const route of reads) {
      await call('GET', route.path, adminCookie).expect(200);
    }
  });

  describe('Bull Board', () => {
    it('answers 401 to a visitor and 403 to a customer, for the page and for its API', async () => {
      for (const path of [
        '/api/admin/queues',
        '/api/admin/queues/',
        '/api/admin/queues/api/queues',
      ]) {
        await shop.http().get(path).set('X-Forwarded-For', shop.freshIp()).expect(401);
        await shop
          .http()
          .get(path)
          .set('Cookie', customerCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(403);
      }
      // Its write routes are guarded too: nobody can retry or clean a job without an admin session.
      await shop
        .http()
        .put('/api/admin/queues/api/queues/email/clean/completed')
        .set('Cookie', customerCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(403);
    });

    it('serves the board and its data to an admin', async () => {
      const page = await shop
        .http()
        .get('/api/admin/queues')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(200);
      expect(page.headers['content-type']).toMatch(/text\/html/);
      expect(page.text).toContain('<base href="/api/admin/queues/"');

      const data = await shop
        .http()
        .get('/api/admin/queues/api/queues')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(200);
      const names = (data.body.queues as { name: string }[]).map((queue) => queue.name);
      expect(names).toEqual(
        expect.arrayContaining([
          'email',
          'email-dlq',
          'outbox-relay',
          'order-expiry',
          'refunds',
          'maintenance-sweeper',
        ]),
      );
    });

    it('is read only: an admin cannot clean, empty or retry anything from it (405)', async () => {
      const queues = '/api/admin/queues/api/queues';
      for (const path of [
        `${queues}/email/clean/completed`,
        `${queues}/email/empty`,
        `${queues}/email/retry/failed`,
      ]) {
        await shop
          .http()
          .put(path)
          .set('Cookie', adminCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(405);
      }
      // The data stays readable, and every queue says it is read only.
      const data = await shop
        .http()
        .get(queues)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(200);
      const flags = (data.body.queues as { readOnlyMode: boolean }[]).map((q) => q.readOnlyMode);
      expect(flags.length).toBeGreaterThan(0);
      expect(flags.every(Boolean)).toBe(true);
    });

    it('serves its static files to an admin only', async () => {
      const page = await shop
        .http()
        .get('/api/admin/queues')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp());
      const asset = /(?:src|href)="(static\/[^"]+\.js)"/.exec(page.text)?.[1];
      expect(asset).toBeTruthy();
      await shop
        .http()
        .get(`/api/admin/queues/${asset}`)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(200);
      await shop
        .http()
        .get(`/api/admin/queues/${asset}`)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(401);
    });
  });
});
