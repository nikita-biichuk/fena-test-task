import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  adminRefundListResponseSchema,
  adminRefundResponseSchema,
  formatMinorAmount,
  orderRefundResponseSchema,
  orderReference,
  orderTimelineResponseSchema,
  problemDetailsSchema,
  QUEUE_NAMES,
  refundListResponseSchema,
  refundResponseSchema,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { OrderLifecycleService } from '../../src/modules/orders';
import { PaymentProvider } from '../../src/modules/payments';
import { QueuesService } from '../../src/infrastructure/queue';
import {
  refundJobId,
  RefundJobScheduler,
  RefundProcessingService,
} from '../../src/modules/refunds';
import { seedSettings, SettingsService } from '../../src/modules/settings';

const requestHash = (body: object) =>
  createHash('sha256').update(JSON.stringify(body)).digest('hex');

describe('refunds: request, approval, simulated outcome, worker, sweeper', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let mailpit: MailpitClient;
  let adminCookie: string;
  let adminId: string;
  let provider: PaymentProvider;
  let lifecycle: OrderLifecycleService;
  let processing: RefundProcessingService;
  let scheduler: RefundJobScheduler;
  let settings: SettingsService;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const admin = { type: 'admin', id: 'test' } as const;

  /** A paid order of `quantity` units of a fresh product (stock 10), optionally with a single use coupon. */
  const paidOrder = async (options: { quantity?: number; coupon?: boolean } = {}) => {
    const customer = await shop.newCustomer();
    const product = await shop.newProduct({ inStock: 10 });
    const couponCode = options.coupon
      ? await shop.newCoupon({ percent: 10, max: 1, for: [customer] })
      : undefined;
    const placed = await shop.placeOrder(
      customer,
      [{ productId: product.id, quantity: options.quantity ?? 2 }],
      couponCode,
    );
    await shop.payWithToken(placed).expect(200);
    return {
      customer,
      product,
      couponCode,
      placed,
      id: placed.order.id,
      cookie: await shop.sessionCookie('customer', customer.id),
    };
  };
  type Scenario = Awaited<ReturnType<typeof paidOrder>>;

  const requestRefund = (cookie: string, orderId: string, key: string = randomUUID()) =>
    shop
      .http()
      .post(`/api/orders/${orderId}/refund`)
      .set('Cookie', cookie)
      .set('X-Forwarded-For', shop.freshIp())
      .set(IDEMPOTENCY_KEY_HEADER, key)
      .send({});
  const adminAction = (refundId: string, action: string, body: object = {}) =>
    shop
      .http()
      .post(`/api/admin/refunds/${refundId}/${action}`)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', shop.freshIp())
      .send(body);
  const customerGet = (cookie: string, path: string) =>
    shop.http().get(path).set('Cookie', cookie).set('X-Forwarded-For', shop.freshIp());

  /** The customer asks, and the refund is returned. */
  const requested = async (scenario: Scenario) =>
    refundResponseSchema.parse((await requestRefund(scenario.cookie, scenario.id).expect(201)).body)
      .refund;
  const approved = async (scenario: Scenario) => {
    const refund = await requested(scenario);
    await adminAction(refund.id, 'approve').expect(200);
    return refund;
  };

  const refundRows = (orderId: string) =>
    shop.query('select * from refunds where order_id = $1 order by created_at, id', [orderId]);
  const refundRow = async (refundId: string) =>
    (await shop.query('select * from refunds where id = $1', [refundId]))[0];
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
  const audits = (orderId: string) =>
    shop.query(
      `select action, actor_type, actor_id, outcome from audit_logs
       where target_type = 'order' and target_id = $1 and (category = 'refund' or action = 'order.refunded')
       order by id`,
      [orderId],
    );
  const refundEmails = (orderId: string) =>
    shop.query(
      `select type, to_email from email_outbox where target_type = 'order' and target_id = $1 and type like 'refund_%' order by created_at`,
      [orderId],
    );
  /** The refund email (not the payment confirmation, which may arrive first or last). */
  const refundMessage = (address: string) =>
    waitFor(
      async () =>
        (await mailpit.messagesTo(address)).find((message) => message.Subject.includes('refund')),
      { what: `a refund email to ${address}` },
    );
  const statusOf = async (refundId: string) => (await refundRow(refundId)).status as string;
  const waitForStatus = (refundId: string, status: string) =>
    waitFor(async () => ((await statusOf(refundId)) === status ? true : undefined), {
      what: `refund ${refundId} to be ${status}`,
    });
  const ageOrderPayment = (orderId: string, days: number) =>
    shop.query(`update orders set paid_at = now() - make_interval(days => $2) where id = $1`, [
      orderId,
      days,
    ]);
  /** Stops the job from being queued, like a lost job: the refund stays `processing`. */
  const loseTheJob = () => vi.spyOn(scheduler, 'enqueue').mockResolvedValue(false);
  const makeStale = (refundId: string) =>
    shop.query(
      `update refunds set processing_started_at = now() - interval '5 minutes' where id = $1`,
      [refundId],
    );

  beforeAll(async () => {
    environment = await createTestEnvironment({
      TRUST_PROXY: 'true',
      WORKER_QUEUES: 'email,outbox-relay,refunds',
    });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp();
    worker = await createWorkerTestApp();
    shop = createShopHarness(api);
    provider = api.get(PaymentProvider);
    lifecycle = api.get(OrderLifecycleService, { strict: false });
    processing = api.get(RefundProcessingService, { strict: false });
    scheduler = api.get(RefundJobScheduler, { strict: false });
    settings = api.get(SettingsService);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await settings.update('refundWindowDays', 30, admin);
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('requesting a refund (AC-1, AC-2)', () => {
    it('creates a requested refund for the full stored total of the customer own paid order, and the order stays paid', async () => {
      const scenario = await paidOrder({ coupon: true });
      const response = await requestRefund(scenario.cookie, scenario.id).expect(201);
      expect(response.headers['idempotent-replayed']).toBeUndefined();
      const { refund } = refundResponseSchema.parse(response.body);
      expect(refund).toMatchObject({
        orderId: scenario.id,
        status: 'requested',
        amountMinor: scenario.placed.order.totalMinor,
        currency: 'GBP',
        rejectionReason: null,
      });
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      expect(await refundRows(scenario.id)).toHaveLength(1);
    });

    it('shows the refund on the order and in the customer list, and only to its owner (AC-2)', async () => {
      const scenario = await paidOrder();
      const none = orderRefundResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/refund`).expect(200)).body,
      );
      expect(none.refund).toBeNull();

      const refund = await requested(scenario);
      const onOrder = orderRefundResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/refund`).expect(200)).body,
      );
      expect(onOrder.refund).toMatchObject({ id: refund.id, status: 'requested' });
      const list = refundListResponseSchema.parse(
        (await customerGet(scenario.cookie, '/api/refunds').expect(200)).body,
      );
      expect(list.items.map((entry) => [entry.id, entry.status])).toEqual([
        [refund.id, 'requested'],
      ]);

      const stranger = await shop.newCustomer();
      const strangerCookie = await shop.sessionCookie('customer', stranger.id);
      await customerGet(strangerCookie, `/api/orders/${scenario.id}/refund`).expect(404);
      expect(
        refundListResponseSchema.parse(
          (await customerGet(strangerCookie, '/api/refunds').expect(200)).body,
        ).items,
      ).toEqual([]);
    });

    it('answers 404 for another customer order, and refuses a guest, an admin and a missing key', async () => {
      const scenario = await paidOrder();
      const stranger = await shop.newCustomer();
      const strangerCookie = await shop.sessionCookie('customer', stranger.id);
      await requestRefund(strangerCookie, scenario.id).expect(404);
      await requestRefund(strangerCookie, randomUUID()).expect(404);
      await requestRefund(strangerCookie, 'not-a-uuid').expect(404);

      // A guest holding the private link is not a logged in customer.
      await shop
        .http()
        .post(`/api/orders/${scenario.id}/refund`)
        .set('X-Forwarded-For', shop.freshIp())
        .set(ORDER_TOKEN_HEADER, scenario.placed.accessToken)
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({})
        .expect(401);
      await requestRefund(adminCookie, scenario.id).expect(403);

      const noKey = await shop
        .http()
        .post(`/api/orders/${scenario.id}/refund`)
        .set('Cookie', scenario.cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({})
        .expect(400);
      expect(problem(noKey).code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      expect(await refundRows(scenario.id)).toHaveLength(0);
    });

    it('answers 409 with the reason for an unpaid order, an expired order, a second request and a refunded order', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct();
      const cookie = await shop.sessionCookie('customer', customer.id);

      const pending = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      const unpaid = await requestRefund(cookie, pending.order.id).expect(409);
      expect(problem(unpaid).code).toBe('REFUND_ORDER_NOT_PAID');

      await shop.query(`update orders set payment_status = 'expired' where id = $1`, [
        pending.order.id,
      ]);
      const expired = await requestRefund(cookie, pending.order.id).expect(409);
      expect(problem(expired).code).toBe('REFUND_ORDER_NOT_PAID');

      const scenario = await paidOrder();
      const refund = await requested(scenario);
      const second = await requestRefund(scenario.cookie, scenario.id).expect(409);
      expect(problem(second).code).toBe('REFUND_ALREADY_EXISTS');
      expect(await refundRows(scenario.id)).toHaveLength(1);

      // Still refused while it is approved, and after it completed.
      await adminAction(refund.id, 'approve').expect(200);
      expect(problem(await requestRefund(scenario.cookie, scenario.id).expect(409)).code).toBe(
        'REFUND_ALREADY_EXISTS',
      );
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      expect(problem(await requestRefund(scenario.cookie, scenario.id).expect(409)).code).toBe(
        'REFUND_ALREADY_EXISTS',
      );
      expect(await refundRows(scenario.id)).toHaveLength(1);
    });

    it('uses refundWindowDays as it is at the moment of the request', async () => {
      const scenario = await paidOrder();
      await ageOrderPayment(scenario.id, 31);
      const closed = await requestRefund(scenario.cookie, scenario.id).expect(409);
      expect(problem(closed).code).toBe('REFUND_WINDOW_CLOSED');

      await settings.update('refundWindowDays', 40, admin);
      const refund = refundResponseSchema.parse(
        (await requestRefund(scenario.cookie, scenario.id).expect(201)).body,
      ).refund;
      expect(refund.status).toBe('requested');

      const other = await paidOrder();
      await ageOrderPayment(other.id, 3);
      await settings.update('refundWindowDays', 2, admin);
      expect(problem(await requestRefund(other.cookie, other.id).expect(409)).code).toBe(
        'REFUND_WINDOW_CLOSED',
      );
      await settings.update('refundWindowDays', 30, admin);
      await requestRefund(other.cookie, other.id).expect(201);
    });

    it('counts the window from the payment, not from when the order was placed', async () => {
      const scenario = await paidOrder();
      await shop.query(`update orders set created_at = now() - interval '90 days' where id = $1`, [
        scenario.id,
      ]);
      await requestRefund(scenario.cookie, scenario.id).expect(201);
    });
  });

  describe('idempotency of the request (AC-1)', () => {
    it('returns the stored answer for a repeated key and creates and audits one refund only', async () => {
      const scenario = await paidOrder();
      const key = randomUUID();
      const first = await requestRefund(scenario.cookie, scenario.id, key).expect(201);
      const again = await requestRefund(scenario.cookie, scenario.id, key).expect(201);
      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(again.body).toEqual(first.body);
      expect(await refundRows(scenario.id)).toHaveLength(1);
      expect(
        (await audits(scenario.id)).filter((row) => row.action === 'refund.requested'),
      ).toHaveLength(1);
    });

    it('scopes a key to the order: the same key on another order is a separate request', async () => {
      const one = await paidOrder();
      const two = await paidOrder();
      const key = randomUUID();
      await requestRefund(one.cookie, one.id, key).expect(201);
      const second = await requestRefund(two.cookie, two.id, key).expect(201);
      expect(second.headers['idempotent-replayed']).toBeUndefined();
      expect(await refundRows(two.id)).toHaveLength(1);
    });

    it('answers 409 to a duplicate that arrives while the first is still running, then the first finishes', async () => {
      const scenario = await paidOrder();
      const key = randomUUID();
      let release!: () => void;
      let entered!: () => void;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const reached = new Promise<void>((resolve) => (entered = resolve));
      const original = lifecycle.lockForRefund.bind(lifecycle);
      vi.spyOn(lifecycle, 'lockForRefund').mockImplementationOnce(async (orderId) => {
        entered();
        await gate;
        return original(orderId);
      });

      const first = requestRefund(scenario.cookie, scenario.id, key).then((response) => response);
      await reached;
      const duplicate = await requestRefund(scenario.cookie, scenario.id, key).expect(409);
      expect(problem(duplicate).code).toBe('REQUEST_IN_PROGRESS');
      release();
      expect((await first).status).toBe(201);
      expect(await refundRows(scenario.id)).toHaveLength(1);
    });

    it('runs a key again when its first request never finished (a crashed claim past its lease)', async () => {
      const scenario = await paidOrder();
      const key = randomUUID();
      await shop.query(
        `insert into idempotency_keys (endpoint, resource_id, key, request_hash, status, lease_token, locked_until, expires_at)
         values ('orders.refund', $1, $2, $3, 'in_progress', gen_random_uuid(), now() + interval '30 seconds', now() + interval '24 hours')`,
        [scenario.id, key, requestHash({})],
      );
      const blocked = await requestRefund(scenario.cookie, scenario.id, key).expect(409);
      expect(problem(blocked).code).toBe('REQUEST_IN_PROGRESS');
      await shop.query(
        `update idempotency_keys set locked_until = now() - interval '1 second' where key = $1`,
        [key],
      );
      await requestRefund(scenario.cookie, scenario.id, key).expect(201);
      expect(await refundRows(scenario.id)).toHaveLength(1);
    });

    it('does not store a refused request: after the refusal is gone the same key works', async () => {
      const scenario = await paidOrder();
      await ageOrderPayment(scenario.id, 31);
      const key = randomUUID();
      await requestRefund(scenario.cookie, scenario.id, key).expect(409);
      expect(
        await shop.count('select count(*)::int n from idempotency_keys where key = $1', [key]),
      ).toBe(0);
      await ageOrderPayment(scenario.id, 1);
      await requestRefund(scenario.cookie, scenario.id, key).expect(201);
    });

    it('stops replaying a key after 24 hours', async () => {
      const scenario = await paidOrder();
      const key = randomUUID();
      await requestRefund(scenario.cookie, scenario.id, key).expect(201);
      await shop.query(
        `update idempotency_keys set expires_at = now() - interval '1 minute' where key = $1`,
        [key],
      );
      // The expired key is taken over and the work runs again: the refund now exists, so it is refused.
      const later = await requestRefund(scenario.cookie, scenario.id, key).expect(409);
      expect(problem(later).code).toBe('REFUND_ALREADY_EXISTS');
    });

    it('lets exactly one of two simultaneous requests with different keys win', async () => {
      const scenario = await paidOrder();
      const responses = await Promise.all([
        requestRefund(scenario.cookie, scenario.id),
        requestRefund(scenario.cookie, scenario.id),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
      expect(await refundRows(scenario.id)).toHaveLength(1);
    });
  });

  describe('one open refund per order, enforced by the database', () => {
    const insertRefund = (orderId: string, customerId: string, status = 'requested') =>
      shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at)
         values ($1, $2, 100, 'GBP', $3, $4, $5)`,
        [
          orderId,
          customerId,
          status,
          status === 'rejected' ? 'No' : null,
          status === 'requested' ? null : new Date(),
        ],
      );

    it('refuses a second refund that is not rejected, even by a direct insert', async () => {
      const scenario = await paidOrder();
      await insertRefund(scenario.id, scenario.customer.id);
      await expect(insertRefund(scenario.id, scenario.customer.id)).rejects.toMatchObject({
        code: '23505',
      });
      await expect(
        insertRefund(scenario.id, scenario.customer.id, 'approved'),
      ).rejects.toMatchObject({ code: '23505' });
    });

    it('allows any number of rejected refunds beside one open one', async () => {
      const scenario = await paidOrder();
      await insertRefund(scenario.id, scenario.customer.id, 'rejected');
      await insertRefund(scenario.id, scenario.customer.id, 'rejected');
      await insertRefund(scenario.id, scenario.customer.id, 'requested');
      expect(await refundRows(scenario.id)).toHaveLength(3);
    });

    it('stores the simulated outcome with a processing refund: a processing row without one is refused', async () => {
      const scenario = await paidOrder();
      await expect(
        shop.query(
          `insert into refunds (order_id, customer_id, amount_minor, currency, status, decided_at, processing_started_at)
           values ($1, $2, 100, 'GBP', 'processing', now(), now())`,
          [scenario.id, scenario.customer.id],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  describe('the admin queue and decisions (AC-3)', () => {
    it('refuses a customer (403) and a visitor (401)', async () => {
      const scenario = await paidOrder();
      await shop
        .http()
        .get('/api/admin/refunds')
        .set('Cookie', scenario.cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(403);
      await shop
        .http()
        .get('/api/admin/refunds')
        .set('X-Forwarded-For', shop.freshIp())
        .expect(401);
      const refund = await requested(scenario);
      await shop
        .http()
        .post(`/api/admin/refunds/${refund.id}/approve`)
        .set('Cookie', scenario.cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({})
        .expect(403);
      expect(await statusOf(refund.id)).toBe('requested');
    });

    it('lists requests with the order, the customer, the amount and their age, filters and pages them', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);
      const list = adminRefundListResponseSchema.parse(
        (
          await shop
            .http()
            .get('/api/admin/refunds?status=open&pageSize=100')
            .set('Cookie', adminCookie)
            .set('X-Forwarded-For', shop.freshIp())
            .expect(200)
        ).body,
      );
      const entry = list.items.find((candidate) => candidate.id === refund.id);
      expect(entry).toMatchObject({
        orderId: scenario.id,
        status: 'requested',
        amountMinor: scenario.placed.order.totalMinor,
        currency: 'GBP',
        customer: { id: scenario.customer.id, email: scenario.customer.email, name: 'Ada Buyer' },
        attempts: 0,
        simulatedOutcome: null,
        failureReason: null,
      });
      expect(new Date(entry!.requestedAt).getTime()).toBeLessThanOrEqual(Date.now());
      expect(list.items.length).toBeGreaterThanOrEqual(1);

      const rejectedOnly = adminRefundListResponseSchema.parse(
        (
          await shop
            .http()
            .get('/api/admin/refunds?status=rejected')
            .set('Cookie', adminCookie)
            .set('X-Forwarded-For', shop.freshIp())
            .expect(200)
        ).body,
      );
      expect(rejectedOnly.items.find((candidate) => candidate.id === refund.id)).toBeUndefined();

      const paged = adminRefundListResponseSchema.parse(
        (
          await shop
            .http()
            .get('/api/admin/refunds?limit=1')
            .set('Cookie', adminCookie)
            .set('X-Forwarded-For', shop.freshIp())
            .expect(200)
        ).body,
      );
      expect(paged.items).toHaveLength(1);
      for (const query of ['limit=0', 'limit=1000', 'status=nope', 'cursor=garbage']) {
        await shop
          .http()
          .get(`/api/admin/refunds?${query}`)
          .set('Cookie', adminCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(400);
      }
    });

    it('approves a request without calling the provider, and audits it with the admin', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);
      const providerCall = vi.spyOn(provider, 'refund');
      const response = adminRefundResponseSchema.parse(
        (await adminAction(refund.id, 'approve').expect(200)).body,
      );
      expect(response.refund).toMatchObject({ status: 'approved', decidedAt: expect.any(String) });
      expect(providerCall).not.toHaveBeenCalled();
      expect((await refundRow(refund.id)).decided_by).toBe(adminId);
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      expect(await refundEmails(scenario.id)).toEqual([]);
    });

    it('rejects with a required reason: the order stays paid, the customer is emailed the reason, and may ask again', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);
      for (const body of [{}, { reason: '' }, { reason: '   ' }, { reason: 'x'.repeat(501) }]) {
        await adminAction(refund.id, 'reject', body).expect(400);
      }
      expect(await statusOf(refund.id)).toBe('requested');

      const rejected = adminRefundResponseSchema.parse(
        (await adminAction(refund.id, 'reject', { reason: 'The item was worn out.' }).expect(200))
          .body,
      );
      expect(rejected.refund).toMatchObject({
        status: 'rejected',
        rejectionReason: 'The item was worn out.',
      });
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      expect(await shop.stockOf(scenario.product.id)).toBe(8);

      const rows = await refundEmails(scenario.id);
      expect(rows.map((row) => row.type)).toEqual(['refund_rejected']);
      const message = await refundMessage(scenario.customer.email);
      expect(message.Subject).toContain(orderReference(scenario.id));
      const body = await mailpit.message(message.ID);
      expect(body.Text).toContain('The item was worn out.');

      // The customer sees the reason, and the rejected refund no longer blocks a new request.
      const onOrder = orderRefundResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/refund`).expect(200)).body,
      );
      expect(onOrder.refund).toMatchObject({
        status: 'rejected',
        rejectionReason: 'The item was worn out.',
      });
      const again = refundResponseSchema.parse(
        (await requestRefund(scenario.cookie, scenario.id).expect(201)).body,
      ).refund;
      expect(again.id).not.toBe(refund.id);
      expect(await statusOf(refund.id)).toBe('rejected');
      const latest = orderRefundResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/refund`).expect(200)).body,
      );
      expect(latest.refund?.id).toBe(again.id);
    });

    it('guards every transition: nothing moves from the wrong status, from a final one, or from an unknown refund', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);

      // Not approved yet: no simulation.
      const early = await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(409);
      expect(problem(early).code).toBe('REFUND_INVALID_TRANSITION');
      expect(await statusOf(refund.id)).toBe('requested');

      await adminAction(refund.id, 'approve').expect(200);
      // Approving or rejecting twice, or rejecting an approved refund, changes nothing.
      expect(problem(await adminAction(refund.id, 'approve').expect(409)).code).toBe(
        'REFUND_INVALID_TRANSITION',
      );
      await adminAction(refund.id, 'reject', { reason: 'Too late' }).expect(409);
      expect(await statusOf(refund.id)).toBe('approved');

      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      // Final: nothing moves, and the simulation cannot run again.
      for (const action of ['approve', 'simulate']) {
        await adminAction(refund.id, action, { outcome: 'success' }).expect(409);
      }
      await adminAction(refund.id, 'reject', { reason: 'Too late' }).expect(409);
      expect(await statusOf(refund.id)).toBe('refunded');

      await adminAction(randomUUID(), 'approve').expect(404);
      await adminAction('not-a-uuid', 'approve').expect(404);
      await adminAction(refund.id, 'simulate', { outcome: 'maybe' }).expect(400);
    });

    it('refuses a simulation while the refund is processing, so a double click cannot start two attempts', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      loseTheJob();
      const clicks = await Promise.all([
        adminAction(refund.id, 'simulate', { outcome: 'success' }),
        adminAction(refund.id, 'simulate', { outcome: 'success' }),
      ]);
      expect(clicks.map((response) => response.status).sort()).toEqual([200, 409]);
      expect((await refundRow(refund.id)).attempts).toBe(1);
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(409);
    });

    it('lets exactly one of an approve and a reject at the same time win, with one decision audit row and a matching email', async () => {
      for (let round = 0; round < 3; round += 1) {
        const scenario = await paidOrder();
        const refund = await requested(scenario);
        const [approve, reject] = await Promise.all([
          adminAction(refund.id, 'approve'),
          adminAction(refund.id, 'reject', { reason: 'Not eligible.' }),
        ]);
        expect([approve.status, reject.status].sort()).toEqual([200, 409]);
        const loser = approve.status === 409 ? approve : reject;
        expect(problem(loser).code).toBe('REFUND_INVALID_TRANSITION');

        const approvedWon = approve.status === 200;
        expect(await statusOf(refund.id)).toBe(approvedWon ? 'approved' : 'rejected');
        const decisions = (await audits(scenario.id)).filter(
          (row) => row.action === 'refund.approved' || row.action === 'refund.rejected',
        );
        expect(decisions.map((row) => row.action)).toEqual([
          approvedWon ? 'refund.approved' : 'refund.rejected',
        ]);
        expect((await refundEmails(scenario.id)).map((row) => row.type)).toEqual(
          approvedWon ? [] : ['refund_rejected'],
        );
        expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      }
    });
  });

  describe('simulating the outcome and the worker (AC-4, AC-6)', () => {
    it('success: stores the outcome with processing, then the worker ends refunded, the order refunded, stock back once, the coupon consumed, counters unchanged, one email', async () => {
      const scenario = await paidOrder({ coupon: true });
      const before = await counters(scenario.customer.id);
      expect(await shop.stockOf(scenario.product.id)).toBe(8);
      const refund = await approved(scenario);

      loseTheJob();
      const started = adminRefundResponseSchema.parse(
        (await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200)).body,
      );
      expect(started.refund).toMatchObject({
        status: 'processing',
        simulatedOutcome: 'success',
        attempts: 1,
      });
      // The outcome sits on the row, in the same update that made it processing.
      const stored = await refundRow(refund.id);
      expect(stored).toMatchObject({ status: 'processing', simulated_outcome: 'success' });
      expect(stored.processing_started_at).not.toBeNull();
      vi.restoreAllMocks();

      // Put the job on the queue as the click would have, and let the worker finish it.
      expect(await scheduler.enqueue({ id: refund.id, attempts: 1 })).toBe(true);
      await waitForStatus(refund.id, 'refunded');

      const done = await refundRow(refund.id);
      expect(done.completed_at).not.toBeNull();
      expect(done.provider_reference).toMatch(/^mock_refund_/);
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
      expect(await redemptionStatus(scenario.id)).toBe('consumed');
      expect(await counters(scenario.customer.id)).toEqual(before);

      const rows = await refundEmails(scenario.id);
      expect(rows.map((row) => row.type)).toEqual(['refund_completed']);
      const refunded = await refundMessage(scenario.customer.email);
      const text = (await mailpit.message(refunded.ID)).Text;
      expect(text).toContain(`${formatMinorAmount(scenario.placed.order.totalMinor)} GBP`);
      expect(text).toContain(orderReference(scenario.id));
    });

    it('success through the real queue: the click queues the job and the worker completes it', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
    });

    it('keeps a single use coupon used after the refund: it cannot be used for a new order', async () => {
      const scenario = await paidOrder({ coupon: true });
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      expect(await redemptionStatus(scenario.id)).toBe('consumed');
      const quote = await shop
        .http()
        .post('/api/orders/quote')
        .set('X-Forwarded-For', shop.freshIp())
        .send({
          email: scenario.customer.email,
          items: [{ productId: scenario.product.id, quantity: 1 }],
          couponCode: scenario.couponCode,
        });
      expect(quote.status).toBe(422);
      expect(problem(quote).code).toBe('COUPON_EXHAUSTED');
    });

    it('failure: ends refund_failed with no email, the order stays paid, stock is not added back, and the customer still sees processing', async () => {
      const scenario = await paidOrder();
      const before = await counters(scenario.customer.id);
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200);
      await waitForStatus(refund.id, 'refund_failed');

      const row = await refundRow(refund.id);
      expect(row.failure_reason).toBe('provider_unavailable');
      expect(row.simulated_outcome).toBe('failure');
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      expect(await shop.stockOf(scenario.product.id)).toBe(8);
      expect(await counters(scenario.customer.id)).toEqual(before);
      expect(await refundEmails(scenario.id)).toEqual([]);

      const admins = adminRefundListResponseSchema.parse(
        (
          await shop
            .http()
            .get('/api/admin/refunds?status=refund_failed&pageSize=100')
            .set('Cookie', adminCookie)
            .set('X-Forwarded-For', shop.freshIp())
            .expect(200)
        ).body,
      );
      expect(admins.items.find((entry) => entry.id === refund.id)).toMatchObject({
        status: 'refund_failed',
        failureReason: 'provider_unavailable',
      });

      // The customer is not alarmed: no failure status, no reason, no internal fields.
      const onOrder = (
        await customerGet(scenario.cookie, `/api/orders/${scenario.id}/refund`).expect(200)
      ).body as { refund: Record<string, unknown> };
      expect(onOrder.refund['status']).toBe('processing');
      expect(Object.keys(onOrder.refund).sort()).toEqual([
        'amountMinor',
        'currency',
        'id',
        'orderId',
        'rejectionReason',
        'requestedAt',
        'status',
        'updatedAt',
      ]);
      const timeline = orderTimelineResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/timeline`).expect(200))
          .body,
      );
      expect(JSON.stringify(timeline)).not.toMatch(/fail|provider_unavailable/i);
    });

    it('retry after a failure with the same buttons: a new attempt ends refunded, stock added back once, one email', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200);
      await waitForStatus(refund.id, 'refund_failed');

      // A failed attempt can fail again (a different reason), and then succeed.
      const second = adminRefundResponseSchema.parse(
        (await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200)).body,
      );
      expect(second.refund).toMatchObject({
        status: 'processing',
        attempts: 2,
        failureReason: null,
      });
      await waitFor(
        async () =>
          (await refundRow(refund.id)).failure_reason === 'insufficient_balance' ? true : undefined,
        { what: 'the second failed attempt' },
      );
      expect(await shop.stockOf(scenario.product.id)).toBe(8);

      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      const done = await refundRow(refund.id);
      expect(done.attempts).toBe(3);
      expect(done.failure_reason).toBeNull();
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
      const rows = await refundEmails(scenario.id);
      expect(rows.map((row) => row.type)).toEqual(['refund_completed']);
    });

    it('reads the outcome from the row in Postgres, not from the job or the click', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      // Whatever the row says when the worker runs is what happens.
      await shop.query(`update refunds set simulated_outcome = 'failure' where id = $1`, [
        refund.id,
      ]);
      expect(await processing.process(refund.id)).toBe('refund_failed');
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
    });

    it('adds the stock back exactly once when the job and the sweeper run at the same time', async () => {
      const scenario = await paidOrder({ quantity: 3 });
      const refund = await approved(scenario);
      loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      expect(await shop.stockOf(scenario.product.id)).toBe(7);

      const results = await Promise.all([
        processing.process(refund.id),
        processing.process(refund.id),
        processing.process(refund.id),
      ]);
      expect(results.filter((result) => result === 'refunded')).toHaveLength(1);
      expect(results.filter((result) => result === 'skipped')).toHaveLength(2);
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
      expect(await refundEmails(scenario.id)).toHaveLength(1);
      expect(
        (await audits(scenario.id)).filter((row) => row.action === 'order.refunded'),
      ).toHaveLength(1);
      // A later call changes nothing.
      expect(await processing.process(refund.id)).toBe('skipped');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
    });
  });

  describe('a refund stuck in processing (AC-5)', () => {
    it('is put back on the queue by the sweeper and ends refunded', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      const lost = loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);

      // A fresh processing refund is left alone.
      expect(await processing.sweepStuck(60)).toEqual({ found: 0, queued: 0 });
      expect(await statusOf(refund.id)).toBe('processing');

      await makeStale(refund.id);
      lost.mockRestore();
      expect(await processing.sweepStuck(60)).toEqual({ found: 1, queued: 1 });
      await waitForStatus(refund.id, 'refunded');
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
    });

    it('ends refund_failed when the stored outcome was failure', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      const lost = loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200);
      await makeStale(refund.id);
      lost.mockRestore();
      await processing.sweepStuck(60);
      await waitForStatus(refund.id, 'refund_failed');
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
    });

    it('recovers a worker crash mid refund: the provider call throws, nothing changes, the sweeper finishes it', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      const lost = loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);

      vi.spyOn(provider, 'refund').mockRejectedValueOnce(new Error('worker died'));
      await expect(processing.process(refund.id)).rejects.toThrow('worker died');
      // The transaction rolled back: still processing, the order still paid, stock not touched.
      expect(await statusOf(refund.id)).toBe('processing');
      expect((await orderRow(scenario.id)).payment_status).toBe('paid');
      expect(await shop.stockOf(scenario.product.id)).toBe(8);
      expect(await refundEmails(scenario.id)).toEqual([]);

      await makeStale(refund.id);
      lost.mockRestore();
      await processing.sweepStuck(60);
      await waitForStatus(refund.id, 'refunded');
      expect(await shop.stockOf(scenario.product.id)).toBe(10);
    });

    it('does not queue a refund twice for the same attempt while its job is waiting', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      loseTheJob();
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      vi.restoreAllMocks();
      // The worker of this file is paused by holding the processing transaction on the order row.
      const client = await shop.database.pool.connect();
      try {
        await client.query('begin');
        await client.query('select 1 from orders where id = $1 for update', [scenario.id]);
        expect(await scheduler.enqueue({ id: refund.id, attempts: 1 })).toBe(true);
        expect(await scheduler.enqueue({ id: refund.id, attempts: 1 })).toBe(true);
        const waiting = await api
          .get(QueuesService)
          .get(QUEUE_NAMES.refunds)
          .getJobs(['waiting', 'active', 'delayed']);
        expect(waiting.filter((job) => job.id === refundJobId(refund.id, 1))).toHaveLength(1);
      } finally {
        await client.query('commit');
        client.release();
      }
      await waitForStatus(refund.id, 'refunded');
    });
  });

  describe('audit (AC-7)', () => {
    it('records every transition of a completed refund with its actor', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200);
      await waitForStatus(refund.id, 'refund_failed');
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');

      const rows = await audits(scenario.id);
      expect(
        rows.map((row) => [row.action, row.actor_type, row.actor_id ?? null, row.outcome]),
      ).toEqual([
        ['refund.requested', 'customer', scenario.customer.id, 'success'],
        ['refund.approved', 'admin', adminId, 'success'],
        ['refund.processing', 'admin', adminId, 'success'],
        ['refund.failed', 'system', null, 'failure'],
        ['refund.processing', 'admin', adminId, 'success'],
        ['order.refunded', 'system', null, 'success'],
        ['refund.completed', 'system', null, 'success'],
      ]);
      const metadata = await shop.query(
        `select metadata from audit_logs where target_id = $1 and action = 'refund.processing' order by id`,
        [scenario.id],
      );
      expect(metadata.map((row) => [row.metadata.simulate, row.metadata.attempt])).toEqual([
        ['failure', 1],
        ['success', 2],
      ]);
    });

    it('audits a rejection with its actor and reason, and shows the customer facing steps on the order timeline', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);
      await adminAction(refund.id, 'reject', { reason: 'Outside the policy' }).expect(200);
      const rows = await audits(scenario.id);
      expect(rows.map((row) => [row.action, row.actor_type])).toEqual([
        ['refund.requested', 'customer'],
        ['refund.rejected', 'admin'],
      ]);
      const reason = await shop.query(
        `select metadata->>'reason' r from audit_logs where target_id = $1 and action = 'refund.rejected'`,
        [scenario.id],
      );
      expect(reason[0].r).toBe('Outside the policy');

      const timeline = orderTimelineResponseSchema.parse(
        (await customerGet(scenario.cookie, `/api/orders/${scenario.id}/timeline`).expect(200))
          .body,
      );
      expect(timeline.entries.map((entry) => entry.kind)).toEqual([
        'created',
        'payment_attempt',
        'paid',
        'refund_requested',
        'refund_rejected',
      ]);
      expect(JSON.stringify(timeline)).not.toContain('Outside the policy');
    });

    it('records the status before and after on every admin step, and the reason on a rejection', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'failure' }).expect(200);
      await waitForStatus(refund.id, 'refund_failed');
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      const processing = await shop.query(
        `select metadata->'changes' c from audit_logs where target_id = $1 and action = 'refund.processing' order by id`,
        [scenario.id],
      );
      expect(processing.map((row) => row.c)).toEqual([
        { status: { from: 'approved', to: 'processing' } },
        { status: { from: 'refund_failed', to: 'processing' } },
      ]);
      const approvedRow = await shop.query(
        `select metadata->'changes' c from audit_logs where target_id = $1 and action = 'refund.approved'`,
        [scenario.id],
      );
      expect(approvedRow[0].c).toEqual({ status: { from: 'requested', to: 'approved' } });

      const other = await paidOrder();
      const pending = await requested(other);
      await adminAction(pending.id, 'reject', { reason: 'Outside the policy' }).expect(200);
      const rejected = await shop.query(
        `select metadata->'changes' c from audit_logs where target_id = $1 and action = 'refund.rejected'`,
        [other.id],
      );
      expect(rejected[0].c).toEqual({
        status: { from: 'requested', to: 'rejected' },
        rejectionReason: { from: null, to: 'Outside the policy' },
      });
    });

    it('a refused request writes no refund and no audit row', async () => {
      const scenario = await paidOrder();
      await ageOrderPayment(scenario.id, 31);
      await requestRefund(scenario.cookie, scenario.id).expect(409);
      expect(await refundRows(scenario.id)).toHaveLength(0);
      expect(await audits(scenario.id)).toEqual([]);
    });
  });

  describe('counters and order status (AC-6)', () => {
    it('leaves completed and abandoned counters untouched through request, rejection, approval and completion', async () => {
      const scenario = await paidOrder();
      const before = await counters(scenario.customer.id);
      const first = await requested(scenario);
      await adminAction(first.id, 'reject', { reason: 'No' }).expect(200);
      expect(await counters(scenario.customer.id)).toEqual(before);
      const second = await requested(scenario);
      await adminAction(second.id, 'approve').expect(200);
      await adminAction(second.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(second.id, 'refunded');
      expect(await counters(scenario.customer.id)).toEqual(before);
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
    });

    it('pages the customer refund list by cursor', async () => {
      const scenario = await paidOrder();
      await shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at, created_at)
         select $1, $2, 100, 'GBP', 'rejected', 'No', now(), now() - make_interval(secs => n)
           from generate_series(1, 52) n`,
        [scenario.id, scenario.customer.id],
      );
      const first = refundListResponseSchema.parse(
        (await customerGet(scenario.cookie, '/api/refunds?limit=50').expect(200)).body,
      );
      expect(first.items).toHaveLength(50);
      expect(first.prevCursor).toBeNull();
      const second = refundListResponseSchema.parse(
        (
          await customerGet(
            scenario.cookie,
            `/api/refunds?limit=50&cursor=${first.nextCursor}`,
          ).expect(200)
        ).body,
      );
      expect(second.items).toHaveLength(2);
      expect(second.nextCursor).toBeNull();
      await customerGet(scenario.cookie, '/api/refunds?limit=0').expect(400);
    });

    it('shows refunded orders in My orders and on the order page with the status refunded', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      const order = (await customerGet(scenario.cookie, `/api/orders/${scenario.id}`).expect(200))
        .body as { status: string };
      expect(order.status).toBe('refunded');
      const list = (await customerGet(scenario.cookie, '/api/orders').expect(200)).body as {
        items: { id: string; status: string }[];
      };
      expect(list.items.find((entry) => entry.id === scenario.id)?.status).toBe('refunded');
    });

    it('does not let a refunded order be paid or expired again', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');
      await shop.payWithToken(scenario.placed).expect(409);
      expect(await lifecycle.expire(scenario.id, 'sweeper')).toBe('skipped');
      expect((await orderRow(scenario.id)).payment_status).toBe('refunded');
    });
  });

  describe('migration 0006: paid_at of orders paid before it', () => {
    it('gives a paid order the time of its succeeded payment attempt', async () => {
      const scenario = await paidOrder();
      const attempt = (
        await shop.query(
          `select created_at from payment_attempts where order_id = $1 and outcome = 'succeeded'`,
          [scenario.id],
        )
      )[0];
      const migration = readFileSync(resolve(__dirname, '../../drizzle/0006_refunds.sql'), 'utf8');
      const backfill = migration
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
        .find((statement) => statement.includes('UPDATE "orders" SET "paid_at"'));
      expect(backfill).toBeDefined();

      // Make the order look like it was paid before the column existed, then run the backfill.
      await shop.query('alter table orders drop constraint orders_paid_at_check');
      await shop.query(`update orders set paid_at = null where id = $1`, [scenario.id]);
      await shop.query(backfill!);
      expect((await orderRow(scenario.id)).paid_at).toEqual(attempt.created_at);
      await shop.query(
        `alter table orders add constraint orders_paid_at_check check ((payment_status in ('paid', 'refunded')) = (paid_at is not null))`,
      );
    });

    it('falls back to the last update of a paid order with no succeeded payment attempt', async () => {
      const scenario = await paidOrder();
      const migration = readFileSync(resolve(__dirname, '../../drizzle/0006_refunds.sql'), 'utf8');
      const backfill = migration
        .split('--> statement-breakpoint')
        .map((statement) => statement.trim())
        .find((statement) => statement.includes('UPDATE "orders" SET "paid_at"'));
      expect(backfill).toBeDefined();

      await shop.query('alter table orders drop constraint orders_paid_at_check');
      await shop.query('delete from payment_attempts where order_id = $1', [scenario.id]);
      await shop.query(`update orders set paid_at = null where id = $1`, [scenario.id]);
      await shop.query(backfill!);
      const row = await orderRow(scenario.id);
      expect(row.paid_at).toEqual(row.updated_at);
      await shop.query(
        `alter table orders add constraint orders_paid_at_check check ((payment_status in ('paid', 'refunded')) = (paid_at is not null))`,
      );
    });
  });

  describe('refund emails go to the address on the order', () => {
    const changeCustomerEmail = async (scenario: Scenario) => {
      const changed = `changed-${randomUUID()}@example.com`;
      await shop.query('update customers set email = $2 where id = $1', [
        scenario.customer.id,
        changed,
      ]);
      return changed;
    };

    it('sends refund completed to the order email even when the customer email changed since', async () => {
      const scenario = await paidOrder();
      const refund = await approved(scenario);
      const changed = await changeCustomerEmail(scenario);
      await adminAction(refund.id, 'simulate', { outcome: 'success' }).expect(200);
      await waitForStatus(refund.id, 'refunded');

      expect(await refundEmails(scenario.id)).toEqual([
        expect.objectContaining({ type: 'refund_completed', to_email: scenario.customer.email }),
      ]);
      expect(await refundMessage(scenario.customer.email)).toBeDefined();
      expect(await mailpit.messagesTo(changed)).toHaveLength(0);
    });

    it('sends refund rejected to the order email even when the customer email changed since', async () => {
      const scenario = await paidOrder();
      const refund = await requested(scenario);
      const changed = await changeCustomerEmail(scenario);
      await adminAction(refund.id, 'reject', { reason: 'Not eligible.' }).expect(200);

      expect(await refundEmails(scenario.id)).toEqual([
        expect.objectContaining({ type: 'refund_rejected', to_email: scenario.customer.email }),
      ]);
      expect(await mailpit.messagesTo(changed)).toHaveLength(0);
    });
  });
});
