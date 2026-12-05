import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DelayedError, type Job } from 'bullmq';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ORDER_TOKEN_HEADER,
  QUEUE_NAMES,
  orderTimelineEntrySchema,
  orderTimelineResponseSchema,
  problemDetailsSchema,
  quoteSchema,
  reorderResponseSchema,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { IdempotencyService } from '../../src/infrastructure/idempotency';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { OrderExpiryProcessor, OrderLifecycleService } from '../../src/modules/orders';
import { QueuesService, WorkerRunner } from '../../src/infrastructure/queue';
import { seedSettings, SettingsService } from '../../src/modules/settings';

describe('order lifecycle: expiry job, sweeper, timeline, reorder', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let mailpit: MailpitClient;
  let lifecycle: OrderLifecycleService;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const orderRow = async (id: string) =>
    (await shop.query('select * from orders where id = $1', [id]))[0];
  const counters = async (customerId: string) =>
    (
      await shop.query(
        'select completed_orders_count c, abandoned_orders_count a from customers where id = $1',
        [customerId],
      )
    )[0] as { c: number; a: number };
  const redemptionStatus = async (orderId: string) =>
    (await shop.query('select status from coupon_redemptions where order_id = $1', [orderId]))[0]
      ?.status as string | undefined;
  const makeDue = (orderId: string) =>
    shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
      orderId,
    ]);
  const expiryQueue = () => api.get(QueuesService).get(QUEUE_NAMES.orderExpiry);

  /** A new customer with an order of 3 units of one product, with a limited coupon, as in a real checkout. */
  const placeScenario = async () => {
    const customer = await shop.newCustomer();
    const product = await shop.newProduct({ inStock: 10 });
    const couponCode = await shop.newCoupon({ percent: 10, max: 1, for: [customer] });
    const placed = await shop.placeOrder(
      customer,
      [{ productId: product.id, quantity: 3 }],
      couponCode,
    );
    return { customer, product, couponCode, placed, id: placed.order.id };
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp();
    worker = await createWorkerTestApp();
    shop = createShopHarness(api);
    lifecycle = api.get(OrderLifecycleService, { strict: false });
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('expiry (AC-5)', () => {
    it('expires a due pending order: releases its stock and coupon, counts it abandoned, audits it, sends no email', async () => {
      const { customer, product, couponCode, id } = await placeScenario();
      expect(await shop.stockOf(product.id)).toBe(7);
      expect(await redemptionStatus(id)).toBe('reserved');
      await makeDue(id);

      expect(await lifecycle.expire(id, 'job')).toBe('expired');

      expect((await orderRow(id)).payment_status).toBe('expired');
      expect(await shop.stockOf(product.id)).toBe(10);
      expect(await redemptionStatus(id)).toBe('released');
      expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
      const audited = await shop.query(
        `select actor_type, outcome, metadata from audit_logs where action = 'order.expired' and target_id = $1`,
        [id],
      );
      expect(audited).toEqual([
        { actor_type: 'system', outcome: 'success', metadata: { trigger: 'job' } },
      ]);
      // No expiry email, whatever happens next.
      expect(
        await shop.count('select count(*)::int n from email_outbox where target_id = $1', [id]),
      ).toBe(0);
      await new Promise((resolve) => setTimeout(resolve, 800));
      expect(await mailpit.messagesTo(customer.email)).toHaveLength(0);

      // The released coupon (limited to one use) can be used by a new order.
      await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }], couponCode);
    });

    it('is idempotent: a second run, a run before the deadline, and a run on a paid order change nothing', async () => {
      const due = await placeScenario();
      await makeDue(due.id);
      expect(await lifecycle.expire(due.id, 'job')).toBe('expired');
      expect(await lifecycle.expire(due.id, 'job')).toBe('skipped');
      expect(await lifecycle.expire(due.id, 'sweeper')).toBe('skipped');
      expect(await shop.stockOf(due.product.id)).toBe(10);
      expect(await counters(due.customer.id)).toEqual({ c: 0, a: 1 });

      const early = await placeScenario();
      // Not due yet: left alone, and told how long the database clock still has to run.
      const notDue = await lifecycle.expire(early.id, 'job');
      expect(notDue).toMatchObject({ status: 'not_due' });
      expect((notDue as { remainingMs: number }).remainingMs).toBeGreaterThan(590_000);
      expect((notDue as { remainingMs: number }).remainingMs).toBeLessThanOrEqual(600_000);
      expect((await orderRow(early.id)).payment_status).toBe('pending');
      expect(await shop.stockOf(early.product.id)).toBe(7);

      const paid = await placeScenario();
      await shop.payWithToken(paid.placed).expect(200);
      await makeDue(paid.id);
      expect(await lifecycle.expire(paid.id, 'job')).toBe('skipped');
      expect((await orderRow(paid.id)).payment_status).toBe('paid');
      expect(await shop.stockOf(paid.product.id)).toBe(7);
      expect(await counters(paid.customer.id)).toEqual({ c: 1, a: 0 });
    });

    it('releases stock that went negative on an out of stock sale, and several lines of one order', async () => {
      const customer = await shop.newCustomer();
      const backorder = await shop.newProduct({ inStock: 0, allowSellingWhenOutOfStock: true });
      const plain = await shop.newProduct({ inStock: 4 });
      const placed = await shop.placeOrder(customer, [
        { productId: backorder.id, quantity: 2 },
        { productId: plain.id, quantity: 4 },
      ]);
      expect(await shop.stockOf(backorder.id)).toBe(-2);
      expect(await shop.stockOf(plain.id)).toBe(0);
      await makeDue(placed.order.id);
      await lifecycle.expire(placed.order.id, 'job');
      expect(await shop.stockOf(backorder.id)).toBe(0);
      expect(await shop.stockOf(plain.id)).toBe(4);
    });

    it('schedules a delayed job for the order, with the order ID as the job ID', async () => {
      const { id } = await placeScenario();
      const job = await expiryQueue().getJob(id);
      expect(job).toBeDefined();
      expect(job?.id).toBe(id);
      expect(job?.data).toMatchObject({ orderId: id });
      expect(await job?.getState()).toBe('delayed');
      // The default expiry is 10 minutes (plus the small margin).
      expect(job?.opts.delay).toBeGreaterThan(590_000);
      expect(job?.opts.delay).toBeLessThan(612_000);
    });

    it('expires the order by itself in the worker, with no browser and no request', async () => {
      const { customer, product, id } = await placeScenario();
      const job = await expiryQueue().getJob(id);
      // Bring the deadline forward to about 1 second from now, in the database and in the job.
      await shop.query(`update orders set expires_at = now() + interval '1 second' where id = $1`, [
        id,
      ]);
      await job?.changeDelay(1200);

      await waitFor(
        async () => ((await orderRow(id)).payment_status === 'expired' ? true : undefined),
        { what: 'the worker to expire the order', timeoutMs: 20_000 },
      );
      expect(await shop.stockOf(product.id)).toBe(10);
      expect(await redemptionStatus(id)).toBe('released');
      expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
    });
  });

  describe('a job that wakes early (AC-5)', () => {
    const fakeJob = (orderId: string) => {
      const moveToDelayed = vi.fn().mockResolvedValue(undefined);
      return { job: { data: { orderId }, moveToDelayed } as unknown as Job, moveToDelayed };
    };

    it('is moved back to delayed for the remaining time, not dropped, and changes nothing yet', async () => {
      const processor = worker.get(OrderExpiryProcessor, { strict: false });
      const { product, id } = await placeScenario();
      await shop.query(
        `update orders set expires_at = now() + interval '5 seconds' where id = $1`,
        [id],
      );
      const { job, moveToDelayed } = fakeJob(id);

      const before = Date.now();
      await expect(processor.process(job, 'lock-token')).rejects.toBeInstanceOf(DelayedError);

      expect(moveToDelayed).toHaveBeenCalledTimes(1);
      const [timestamp, token] = moveToDelayed.mock.calls[0] as [number, string];
      expect(token).toBe('lock-token');
      // About 5 seconds (plus the margin) from now.
      expect(timestamp - before).toBeGreaterThan(4_000);
      expect(timestamp - before).toBeLessThan(6_500);
      expect((await orderRow(id)).payment_status).toBe('pending');
      expect(await shop.stockOf(product.id)).toBe(7);
    });

    it('expires a due order and ignores a paid one, without moving the job', async () => {
      const processor = worker.get(OrderExpiryProcessor, { strict: false });
      const due = await placeScenario();
      await makeDue(due.id);
      const dueJob = fakeJob(due.id);
      await expect(processor.process(dueJob.job, 't')).resolves.toBe('expired');
      expect(dueJob.moveToDelayed).not.toHaveBeenCalled();

      const paid = await placeScenario();
      await shop.payWithToken(paid.placed).expect(200);
      await makeDue(paid.id);
      const paidJob = fakeJob(paid.id);
      await expect(processor.process(paidJob.job, 't')).resolves.toBe('skipped');
      expect(paidJob.moveToDelayed).not.toHaveBeenCalled();
    });

    it('still expires the order by itself when the real job is woken before the deadline', async () => {
      const { customer, product, id } = await placeScenario();
      await shop.query(
        `update orders set expires_at = now() + interval '2 seconds' where id = $1`,
        [id],
      );
      // Wake the 10 minute job now, as a worker with a fast clock would.
      await (await expiryQueue().getJob(id))?.promote();

      await waitFor(
        async () => ((await orderRow(id)).payment_status === 'expired' ? true : undefined),
        { what: 'the re-delayed job to expire the order', timeoutMs: 20_000 },
      );
      expect(await shop.stockOf(product.id)).toBe(10);
      expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
      expect(
        await shop.count(
          `select count(*)::int n from audit_logs where action = 'order.expired' and target_id = $1`,
          [id],
        ),
      ).toBe(1);
    });
  });

  describe('the sweeper (AC-6)', () => {
    it('expires an overdue pending order whose delayed job was lost, and leaves orders that are not due', async () => {
      const lost = await placeScenario();
      const notDue = await placeScenario();
      const alreadyPaid = await placeScenario();
      await shop.payWithToken(alreadyPaid.placed).expect(200);
      // The job is lost, as if Redis had been flushed.
      await (await expiryQueue().getJob(lost.id))?.remove();
      expect(await expiryQueue().getJob(lost.id)).toBeUndefined();
      await makeDue(lost.id);
      await makeDue(alreadyPaid.id);

      const result = await lifecycle.expireOverdue();

      expect(result.expired).toBeGreaterThanOrEqual(1);
      expect((await orderRow(lost.id)).payment_status).toBe('expired');
      expect(await shop.stockOf(lost.product.id)).toBe(10);
      expect(await counters(lost.customer.id)).toEqual({ c: 0, a: 1 });
      expect((await orderRow(notDue.id)).payment_status).toBe('pending');
      expect((await orderRow(alreadyPaid.id)).payment_status).toBe('paid');
      const audited = await shop.query(
        `select metadata from audit_logs where action = 'order.expired' and target_id = $1`,
        [lost.id],
      );
      expect(audited[0]?.metadata).toEqual({ trigger: 'sweeper' });
    });

    it('is registered to run every minute by the worker, together with the expiry consumer', async () => {
      expect(worker.get(WorkerRunner).activeQueues).toEqual(
        expect.arrayContaining(['order-expiry', 'expiry-sweeper']),
      );
      const schedulers = await api
        .get(QueuesService)
        .get(QUEUE_NAMES.expirySweeper)
        .getJobSchedulers();
      expect(schedulers.map((scheduler) => [scheduler.key, scheduler.every])).toEqual([
        ['expiry-sweeper', 60_000],
      ]);
    });

    it('deletes idempotency keys older than 24 hours when it runs', async () => {
      const { placed } = await placeScenario();
      const key = randomUUID();
      await shop.payWithToken(placed, 'failure', key).expect(200);
      await shop.query(
        `update idempotency_keys set expires_at = now() - interval '1 second' where key = $1`,
        [key],
      );
      expect(await api.get(IdempotencyService).purgeExpired()).toBeGreaterThanOrEqual(1);
      expect(
        await shop.count('select count(*)::int n from idempotency_keys where key = $1', [key]),
      ).toBe(0);
    });
  });

  describe('the timeline (AC-12)', () => {
    it('shows created, each payment attempt, paid and the confirmation email, with only whitelisted fields', async () => {
      const { customer, placed, id } = await placeScenario();
      const userAgent = 'timeline-test-agent/9.9';
      await shop.payWithToken(placed, 'failure').set('User-Agent', userAgent).expect(200);
      await shop.payWithToken(placed, 'success').set('User-Agent', userAgent).expect(200);
      await mailpit.waitForMessages(customer.email);
      await waitFor(async () => {
        const [row] = await shop.query(`select status from email_outbox where target_id = $1`, [
          id,
        ]);
        return row.status === 'sent' ? true : undefined;
      });

      const response = await shop
        .http()
        .get(`/api/orders/${id}/timeline`)
        .set(ORDER_TOKEN_HEADER, placed.accessToken)
        .expect(200);
      const { entries } = orderTimelineResponseSchema.parse(response.body);
      expect(entries.map((entry) => entry.kind)).toEqual([
        'created',
        'payment_attempt',
        'payment_attempt',
        'paid',
        'confirmation_email_sent',
      ]);
      expect(entries[1]).toMatchObject({ outcome: 'failed' });
      expect(entries[1]?.reason).toBeDefined();
      expect(entries[2]).toMatchObject({ outcome: 'succeeded' });
      expect(entries[2]).not.toHaveProperty('reason');
      for (const entry of entries) {
        expect(
          Object.keys(entry)
            .sort()
            .every((key) => ['at', 'kind', 'label', 'outcome', 'reason'].includes(key)),
        ).toBe(true);
        expect(() => orderTimelineEntrySchema.parse(entry)).not.toThrow();
      }
      // Times only ever go forward.
      expect(entries.map((entry) => Date.parse(entry.at))).toEqual(
        [...entries.map((entry) => Date.parse(entry.at))].sort((a, b) => a - b),
      );

      const raw = JSON.stringify(response.body);
      const [created] = await shop.query(
        `select metadata, request_id from audit_logs where action = 'order.created' and target_id = $1`,
        [id],
      );
      // The audit rows hold these, the timeline must not.
      expect(created.metadata.ip).toBeDefined();
      for (const secret of [
        created.metadata.ip,
        userAgent,
        created.request_id,
        'amountMinor',
        'currency',
        customer.email,
        placed.accessToken,
      ]) {
        expect(raw).not.toContain(String(secret));
      }
    });

    it('shows an expiry, never a confirmation email for an unpaid order, and follows the order access rules', async () => {
      const { customer, id } = await placeScenario();
      await makeDue(id);
      await lifecycle.expire(id, 'job');

      const { entries } = orderTimelineResponseSchema.parse(
        (
          await shop
            .http()
            .get(`/api/orders/${id}/timeline`)
            .set('Cookie', await shop.sessionCookie('customer', customer.id))
            .expect(200)
        ).body,
      );
      expect(entries.map((entry) => entry.kind)).toEqual(['created', 'expired']);

      await shop.http().get(`/api/orders/${id}/timeline`).expect(404);
      await shop
        .http()
        .get(`/api/orders/${id}/timeline`)
        .set(ORDER_TOKEN_HEADER, 'wrong')
        .expect(404);
      const stranger = await shop.newCustomer();
      await shop
        .http()
        .get(`/api/orders/${id}/timeline`)
        .set('Cookie', await shop.sessionCookie('customer', stranger.id))
        .expect(404);
    });

    it('leaves out the confirmation entry while the email has not been sent', async () => {
      const settings = worker.get(SettingsService);
      await settings.update('emailFailureRate', 1, { type: 'admin', id: 'test' });
      try {
        const { placed, id } = await placeScenario();
        await shop.payWithToken(placed).expect(200);
        await waitFor(async () => {
          const [row] = await shop.query('select attempts from email_outbox where target_id = $1', [
            id,
          ]);
          return row.attempts >= 1 ? true : undefined;
        });
        const { entries } = orderTimelineResponseSchema.parse(
          (
            await shop
              .http()
              .get(`/api/orders/${id}/timeline`)
              .set(ORDER_TOKEN_HEADER, placed.accessToken)
              .expect(200)
          ).body,
        );
        expect(entries.map((entry) => entry.kind)).toEqual(['created', 'payment_attempt', 'paid']);
      } finally {
        await settings.update('emailFailureRate', 0, { type: 'admin', id: 'test' });
      }
    });
  });

  describe('reorder (AC-10)', () => {
    const reorderAs = (id: string, headers: Record<string, string>) =>
      shop
        .http()
        .post(`/api/orders/${id}/reorder`)
        .set('X-Forwarded-For', shop.freshIp())
        .set(headers);

    it('refills the cart with what can still be bought, tells what changed, and the checkout quotes it fresh', async () => {
      const customer = await shop.newCustomer();
      const kept = await shop.newProduct({ inStock: 10, priceList: { gbpMinor: 10000 } });
      const gone = await shop.newProduct({ inStock: 5 });
      const fewer = await shop.newProduct({ inStock: 6 });
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer] });
      const placed = await shop.placeOrder(
        customer,
        [
          { productId: kept.id, quantity: 2 },
          { productId: gone.id, quantity: 1 },
          { productId: fewer.id, quantity: 5 },
        ],
        couponCode,
      );
      await makeDue(placed.order.id);
      await lifecycle.expire(placed.order.id, 'job');
      // Meanwhile: one product sells out, another is mostly gone, and a price rises.
      await shop.query('update products set in_stock = 0 where id = $1', [gone.id]);
      await shop.query('update products set in_stock = 3 where id = $1', [fewer.id]);
      await shop.query('update products set price_gbp_minor = 12000 where id = $1', [kept.id]);

      const response = await reorderAs(placed.order.id, {
        Cookie: await shop.sessionCookie('customer', customer.id),
      }).expect(200);
      const plan = reorderResponseSchema.parse(response.body);

      expect(plan.items).toEqual([
        { productId: kept.id, quantity: 2 },
        { productId: fewer.id, quantity: 3 },
      ]);
      expect(plan.couponCode).toBe(couponCode);
      expect(plan.email).toBe(customer.email);
      expect(plan.changes).toEqual([
        { kind: 'removed', productId: gone.id, name: expect.any(String), reason: 'out_of_stock' },
        { kind: 'reduced', productId: fewer.id, name: expect.any(String), from: 5, to: 3 },
      ]);
      // Nothing is placed or priced by a reorder: the stock did not move.
      expect(await shop.stockOf(kept.id)).toBe(10);

      // Checkout quotes the refilled cart fresh, at today's price.
      const quote = quoteSchema.parse(
        (
          await shop
            .http()
            .post('/api/orders/quote')
            .set('X-Forwarded-For', shop.freshIp())
            .send({ email: customer.email, items: plan.items, couponCode: plan.couponCode })
            .expect(200)
        ).body,
      );
      expect(quote.lines[0]).toMatchObject({
        productId: kept.id,
        unitPriceMinor: 12000,
        quantity: 2,
      });
      expect(placed.order.lines[0]?.unitPriceMinor).toBe(10000);
    });

    it('works for the holder of the private link, and drops a coupon that is no longer eligible, saying why', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 10 });
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer] });
      const placed = await shop.placeOrder(
        customer,
        [{ productId: product.id, quantity: 1 }],
        couponCode,
      );
      await makeDue(placed.order.id);
      await lifecycle.expire(placed.order.id, 'job');
      await shop.query(`update coupons set expires_at = now() - interval '1 day' where code = $1`, [
        couponCode,
      ]);

      const plan = reorderResponseSchema.parse(
        (await reorderAs(placed.order.id, { [ORDER_TOKEN_HEADER]: placed.accessToken }).expect(200))
          .body,
      );
      expect(plan.items).toEqual([{ productId: product.id, quantity: 1 }]);
      expect(plan.couponCode).toBeNull();
      expect(plan.changes).toEqual([
        { kind: 'coupon_dropped', code: couponCode, reason: 'COUPON_EXPIRED' },
      ]);
    });

    it('returns an empty cart when nothing can be bought any more', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 2 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
      await makeDue(placed.order.id);
      await lifecycle.expire(placed.order.id, 'job');
      await shop.query('update products set in_stock = 0 where id = $1', [product.id]);
      const plan = reorderResponseSchema.parse(
        (await reorderAs(placed.order.id, { [ORDER_TOKEN_HEADER]: placed.accessToken }).expect(200))
          .body,
      );
      expect(plan.items).toEqual([]);
      expect(plan.changes).toHaveLength(1);
    });

    it('refuses an order that is not expired, a stranger, a wrong token and a visitor', async () => {
      const { customer, placed, id } = await placeScenario();
      const owner = { Cookie: await shop.sessionCookie('customer', customer.id) };
      expect(problem(await reorderAs(id, owner).expect(409)).code).toBe('ORDER_NOT_EXPIRED');
      await shop.payWithToken(placed).expect(200);
      expect(problem(await reorderAs(id, owner).expect(409)).code).toBe('ORDER_NOT_EXPIRED');

      const expired = await placeScenario();
      await makeDue(expired.id);
      await lifecycle.expire(expired.id, 'job');
      const stranger = await shop.newCustomer();
      await reorderAs(expired.id, {
        Cookie: await shop.sessionCookie('customer', stranger.id),
      }).expect(404);
      await reorderAs(expired.id, { [ORDER_TOKEN_HEADER]: 'wrong-token' }).expect(404);
      await reorderAs(expired.id, {}).expect(404);
      await reorderAs(expired.id, {
        Cookie: await shop.sessionCookie('customer', expired.customer.id),
      }).expect(200);
    });
  });
});
