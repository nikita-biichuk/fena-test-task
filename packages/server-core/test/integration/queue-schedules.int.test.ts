import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { IDEMPOTENCY_KEY_HEADER, QUEUE_NAMES, refundResponseSchema } from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { QUEUE_SCHEDULE_REFRESH_MS, QueuesService } from '../../src/infrastructure/queue';
import { RefundJobScheduler } from '../../src/modules/refunds';
import { seedSettings } from '../../src/modules/settings';

const SWEEPERS = [
  QUEUE_NAMES.refundSweeper,
  QUEUE_NAMES.expirySweeper,
  QUEUE_NAMES.outboxRelay,
  QUEUE_NAMES.maintenanceSweeper,
];

describe('repeat schedules survive Redis losing its data', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let redis: Redis;

  beforeAll(async () => {
    environment = await createTestEnvironment({
      TRUST_PROXY: 'true',
      WORKER_QUEUES: 'all',
    });
    redis = new Redis(environment.redisUrl);
    api = await createApiTestApp();
    // The worker registers its schedules again every second, instead of every 15.
    worker = await createWorkerTestApp({
      customize: (builder) => builder.overrideProvider(QUEUE_SCHEDULE_REFRESH_MS).useValue(1000),
    });
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    redis.disconnect();
    await environment.cleanup();
  });

  const schedulers = (queue: string) => worker.get(QueuesService).get(queue).getJobSchedulers();
  const schedulerIds = async (queue: string) => (await schedulers(queue)).map((entry) => entry.key);

  it('brings back every sweeper schedule and recovers a stuck refund without a worker restart', async () => {
    for (const queue of SWEEPERS) {
      await waitFor(async () => ((await schedulerIds(queue)).length > 0 ? true : undefined), {
        what: `${queue} to be scheduled`,
      });
    }

    expect(
      (await schedulers(QUEUE_NAMES.maintenanceSweeper)).map((scheduler) => [
        scheduler.key,
        scheduler.every,
      ]),
    ).toEqual([['maintenance-sweeper', 3_600_000]]);

    // A refund stuck in `processing`: its job is lost, and it is older than the sweeper's limit.
    const customer = await shop.newCustomer();
    const product = await shop.newProduct({ inStock: 10 });
    const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
    await shop.payWithToken(placed).expect(200);
    const orderId = placed.order.id;
    const customerCookie = await shop.sessionCookie('customer', customer.id);
    const { cookie: adminCookie } = await shop.adminSession();

    const refund = refundResponseSchema.parse(
      (
        await shop
          .http()
          .post(`/api/orders/${orderId}/refund`)
          .set('Cookie', customerCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .send({})
          .expect(201)
      ).body,
    ).refund;
    const adminPost = (action: string, body: object = {}) =>
      shop
        .http()
        .post(`/api/admin/refunds/${refund.id}/${action}`)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send(body)
        .expect(200);
    await adminPost('approve');
    const lost = vi.spyOn(api.get(RefundJobScheduler, { strict: false }), 'enqueue');
    lost.mockResolvedValue(false);
    await adminPost('simulate', { outcome: 'success' });
    lost.mockRestore();
    await shop.query(
      `update refunds set processing_started_at = now() - interval '5 minutes' where id = $1`,
      [refund.id],
    );

    // Redis loses everything: the schedules, and the refund job that was never added.
    await redis.flushdb();

    // The running worker registers the schedules again, for every sweeper.
    for (const queue of SWEEPERS) {
      await waitFor(async () => ((await schedulerIds(queue)).length > 0 ? true : undefined), {
        what: `${queue} to be scheduled again`,
      });
    }

    // The next sweep (at most 30 s away) puts the refund back on the queue and the job finishes it.
    await waitFor(
      async () => {
        const rows = await shop.query('select status from refunds where id = $1', [refund.id]);
        return rows[0]?.status === 'refunded' ? true : undefined;
      },
      { timeoutMs: 70_000, what: 'the stuck refund to be refunded' },
    );
    expect(
      (await shop.query('select payment_status from orders where id = $1', [orderId]))[0]
        .payment_status,
    ).toBe('refunded');
    expect(await shop.stockOf(product.id)).toBe(10);
  }, 120_000);
});
