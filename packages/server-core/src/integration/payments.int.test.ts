import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  IDEMPOTENCY_KEY_HEADER,
  ORDER_TOKEN_HEADER,
  PAYMENT_FAILURE_REASONS,
  payOrderResponseSchema,
  paymentListResponseSchema,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../testing/app';
import { createTestEnvironment, type TestEnvironment } from '../testing/environment';
import { MailpitClient } from '../testing/mailpit';
import { createShopHarness, type ShopHarness } from '../testing/shop';
import { seedAdmins } from '../modules/admins';
import { createDatabase } from '../modules/database';
import { EMAIL_JOB_OPTIONS, OutboxService, seedEmailTemplates } from '../modules/notifications';
import { OrderLifecycleService } from '../modules/orders';
import { PaymentProvider } from '../modules/payments';
import { seedSettings, SettingsService } from '../modules/settings';

// Retries that wait 300 ms, so a test sees the email retry without waiting for the production backoff.
const FAST_EMAIL_JOBS = {
  attempts: 20,
  backoff: { type: 'fixed', delay: 300 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

describe('payments: pay, idempotency, expiry race, confirmation email', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let mailpit: MailpitClient;
  let provider: PaymentProvider;
  let lifecycle: OrderLifecycleService;
  let workerSettings: SettingsService;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const orderRow = async (id: string) =>
    (await shop.query('select * from orders where id = $1', [id]))[0];
  const attempts = (orderId: string) =>
    shop.query('select * from payment_attempts where order_id = $1 order by created_at, id', [
      orderId,
    ]);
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
  const confirmationRows = (orderId: string) =>
    shop.query(
      `select * from email_outbox where target_type = 'order' and target_id = $1 and type = 'order_confirmation'`,
      [orderId],
    );

  /** Makes the next provider charge wait inside the pay transaction until `release` is called. */
  const holdNextCharge = () => {
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const reached = new Promise<void>((resolve) => (entered = resolve));
    const original = provider.charge.bind(provider);
    vi.spyOn(provider, 'charge').mockImplementationOnce(async (charge) => {
      entered();
      await gate;
      return original(charge);
    });
    return { reached, release };
  };

  /** A new customer with one order of `quantity` units of a fresh product, optionally with a coupon. */
  const placeScenario = async (options: { quantity?: number; coupon?: boolean } = {}) => {
    const customer = await shop.newCustomer();
    const product = await shop.newProduct({ inStock: 10 });
    const couponCode = options.coupon
      ? await shop.newCoupon({ percent: 10, max: 5, for: [customer] })
      : undefined;
    const placed = await shop.placeOrder(
      customer,
      [{ productId: product.id, quantity: options.quantity ?? 2 }],
      couponCode,
    );
    return { customer, product, couponCode, placed, id: placed.order.id };
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp();
    worker = await createWorkerTestApp({
      customize: (builder) => builder.overrideProvider(EMAIL_JOB_OPTIONS).useValue(FAST_EMAIL_JOBS),
    });
    shop = createShopHarness(api);
    provider = api.get(PaymentProvider);
    lifecycle = api.get(OrderLifecycleService, { strict: false });
    workerSettings = worker.get(SettingsService);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdmins(db);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await workerSettings.update('emailFailureRate', 0, { type: 'admin', id: 'test' });
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('pay (success) (AC-1)', () => {
    it('marks the order paid, records the attempt, counts the order, consumes the coupon and writes the outbox row', async () => {
      const { customer, placed, id, couponCode } = await placeScenario({ coupon: true });
      expect(couponCode).toBeDefined();
      expect(await redemptionStatus(id)).toBe('reserved');
      const before = await counters(customer.id);

      const response = await shop.payWithToken(placed).expect(200);
      const body = payOrderResponseSchema.parse(response.body);
      expect(body).toMatchObject({ outcome: 'succeeded', reason: null });
      expect(body.order).toMatchObject({ id, status: 'paid' });

      expect((await orderRow(id)).payment_status).toBe('paid');
      const rows = await attempts(id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        outcome: 'succeeded',
        failure_reason: null,
        provider: 'mock',
        customer_id: customer.id,
        currency: 'GBP',
      });
      expect(Number(rows[0].amount_minor)).toBe(placed.order.totalMinor);
      expect(await counters(customer.id)).toEqual({ c: before.c + 1, a: before.a });
      expect(await redemptionStatus(id)).toBe('consumed');
      const outbox = await confirmationRows(id);
      expect(outbox).toHaveLength(1);
      expect(outbox[0].to_email).toBe(customer.email);
      const audited = await shop.query(
        `select action, actor_type from audit_logs where target_type = 'order' and target_id = $1 order by id`,
        [id],
      );
      expect(audited.map((row) => row.action)).toEqual([
        'order.created',
        'payment.attempt_succeeded',
        'order.paid',
      ]);
    });

    it('does one transaction: a failure writing the outbox row rolls back the whole payment and frees the key', async () => {
      const { customer, placed, id } = await placeScenario({ coupon: true });
      const before = await counters(customer.id);
      const key = randomUUID();
      vi.spyOn(api.get(OutboxService), 'enqueue').mockRejectedValueOnce(new Error('outbox down'));

      await shop.payWithToken(placed, 'success', key).expect(500);

      expect((await orderRow(id)).payment_status).toBe('pending');
      expect(await attempts(id)).toHaveLength(0);
      expect(await counters(customer.id)).toEqual(before);
      expect(await redemptionStatus(id)).toBe('reserved');
      expect(await confirmationRows(id)).toHaveLength(0);
      expect(
        await shop.count('select count(*)::int n from idempotency_keys where resource_id = $1', [
          id,
        ]),
      ).toBe(0);

      // The same key runs again and now succeeds.
      await shop.payWithToken(placed, 'success', key).expect(200);
      expect((await orderRow(id)).payment_status).toBe('paid');
      expect(await confirmationRows(id)).toHaveLength(1);
    });

    it('does not wait for the email: with every email failing, pay still answers 200 and the order stays paid', async () => {
      await workerSettings.update('emailFailureRate', 1, { type: 'admin', id: 'test' });
      const { placed, id } = await placeScenario();
      await shop.payWithToken(placed).expect(200);
      expect((await orderRow(id)).payment_status).toBe('paid');
    });
  });

  describe('pay (fail) (AC-2)', () => {
    it('records a failed attempt with a reason, leaves the order pending and payable, and changes no counter', async () => {
      const { customer, placed, id } = await placeScenario({ coupon: true });
      const before = await counters(customer.id);

      const body = payOrderResponseSchema.parse(
        (await shop.payWithToken(placed, 'failure').expect(200)).body,
      );
      expect(body.outcome).toBe('failed');
      expect(PAYMENT_FAILURE_REASONS).toContain(body.reason);
      expect(body.order.status).toBe('pending');

      const rows = await attempts(id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ outcome: 'failed', failure_reason: body.reason });
      expect((await orderRow(id)).payment_status).toBe('pending');
      expect(await counters(customer.id)).toEqual(before);
      expect(await redemptionStatus(id)).toBe('reserved');
      expect(await confirmationRows(id)).toHaveLength(0);

      // Still payable: a second failure, then a success.
      await shop.payWithToken(placed, 'failure').expect(200);
      const paid = payOrderResponseSchema.parse((await shop.payWithToken(placed).expect(200)).body);
      expect(paid.order.status).toBe('paid');
      expect((await attempts(id)).map((row) => row.outcome)).toEqual([
        'failed',
        'failed',
        'succeeded',
      ]);
    });
  });

  describe('idempotency keys (AC-3)', () => {
    it('refuses a pay request with no Idempotency-Key header or a malformed one', async () => {
      const { placed, id } = await placeScenario();
      const base = () =>
        shop
          .http()
          .post(`/api/orders/${id}/pay`)
          .set('X-Forwarded-For', shop.freshIp())
          .set(ORDER_TOKEN_HEADER, placed.accessToken)
          .send({ simulate: 'success' });
      expect(problem(await base().expect(400)).code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      expect(problem(await base().set(IDEMPOTENCY_KEY_HEADER, 'short').expect(400)).code).toBe(
        'IDEMPOTENCY_KEY_INVALID',
      );
      expect(await attempts(id)).toHaveLength(0);
    });

    it('returns the stored response for the same key and creates no new attempt', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      const first = await shop.payWithToken(placed, 'failure', key).expect(200);
      const second = await shop.payWithToken(placed, 'failure', key).expect(200);

      expect(second.body).toEqual(first.body);
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(second.headers['idempotent-replayed']).toBe('true');
      expect(await attempts(id)).toHaveLength(1);
    });

    it('returns the stored success again, with one payment, one counter bump and one email', async () => {
      const { customer, placed, id } = await placeScenario();
      const before = await counters(customer.id);
      const key = randomUUID();
      const first = await shop.payWithToken(placed, 'success', key).expect(200);
      const second = await shop.payWithToken(placed, 'success', key).expect(200);

      expect(second.body).toEqual(first.body);
      expect(await attempts(id)).toHaveLength(1);
      expect((await counters(customer.id)).c).toBe(before.c + 1);
      expect(await confirmationRows(id)).toHaveLength(1);
    });

    it('answers the same key with a different body with 422 and creates no attempt', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      await shop.payWithToken(placed, 'failure', key).expect(200);
      const reused = await shop.payWithToken(placed, 'success', key).expect(422);

      expect(problem(reused).code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await attempts(id)).toHaveLength(1);
      expect((await orderRow(id)).payment_status).toBe('pending');
    });

    it('answers a duplicate that arrives while the first is still running with 409, and replays once it is done', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      const held = holdNextCharge();

      const first = shop.payWithToken(placed, 'success', key).then((response) => response);
      await held.reached;
      const duplicate = await shop.payWithToken(placed, 'success', key).expect(409);
      expect(problem(duplicate).code).toBe('REQUEST_IN_PROGRESS');

      held.release();
      expect((await first).status).toBe(200);
      const replay = await shop.payWithToken(placed, 'success', key).expect(200);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(await attempts(id)).toHaveLength(1);
    });

    it('runs again a key whose first request never finished, once its lease is over, and only then', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      const claim = (leaseSql: string) =>
        shop.query(
          `insert into idempotency_keys (endpoint, resource_id, key, request_hash, status, lease_token, locked_until, expires_at)
           values ('orders.pay', $1, $2, 'stale', 'in_progress', gen_random_uuid(), ${leaseSql}, now() + interval '24 hours')
           on conflict (endpoint, resource_id, key) do update set locked_until = excluded.locked_until, request_hash = 'stale'`,
          [id, key],
        );

      // A crashed first request whose lease is still running blocks (a different body is a 422).
      await claim(`now() + interval '30 seconds'`);
      const blocked = await shop.payWithToken(placed, 'success', key);
      expect([409, 422]).toContain(blocked.status);
      expect(await attempts(id)).toHaveLength(0);

      // Once the lease is over the same key runs.
      await claim(`now() - interval '1 second'`);
      await shop.payWithToken(placed, 'success', key).expect(200);
      expect(await attempts(id)).toHaveLength(1);
    });

    it('scopes keys per order: the same key on two orders runs twice', async () => {
      const a = await placeScenario();
      const b = await placeScenario();
      const key = randomUUID();
      await shop.payWithToken(a.placed, 'success', key).expect(200);
      const second = await shop.payWithToken(b.placed, 'success', key).expect(200);
      expect(second.headers['idempotent-replayed']).toBeUndefined();
      expect(await attempts(a.id)).toHaveLength(1);
      expect(await attempts(b.id)).toHaveLength(1);
      expect(
        await shop.count(`select count(*)::int n from idempotency_keys where key = $1`, [key]),
      ).toBe(2);
    });

    it('keeps a key for 24 hours and forgets it afterwards', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      await shop.payWithToken(placed, 'failure', key).expect(200);
      const [row] = await shop.query(
        `select (expires_at - created_at) = interval '24 hours' as exact, status from idempotency_keys where key = $1`,
        [key],
      );
      expect(row).toEqual({ exact: true, status: 'completed' });

      await shop.query(
        `update idempotency_keys set expires_at = now() - interval '1 second' where key = $1`,
        [key],
      );
      // Forgotten: the same key may now be used for another request.
      await shop.payWithToken(placed, 'success', key).expect(200);
      expect(await attempts(id)).toHaveLength(2);
    });

    it('does not store a failed request: a 409 for a paid order frees its key', async () => {
      const { placed, id } = await placeScenario();
      await shop.payWithToken(placed).expect(200);
      const key = randomUUID();
      await shop.payWithToken(placed, 'success', key).expect(409);
      expect(
        await shop.count(`select count(*)::int n from idempotency_keys where key = $1`, [key]),
      ).toBe(0);
      expect(await attempts(id)).toHaveLength(1);
    });
  });

  describe('one payment per order (AC-4)', () => {
    it('answers 409 for a paid order and for an expired one', async () => {
      const paid = await placeScenario();
      await shop.payWithToken(paid.placed).expect(200);
      const again = await shop.payWithToken(paid.placed, 'success').expect(409);
      expect(problem(again).code).toBe('ORDER_ALREADY_PAID');
      expect(await attempts(paid.id)).toHaveLength(1);

      const expired = await placeScenario();
      await shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
        expired.id,
      ]);
      expect(await lifecycle.expire(expired.id, 'job')).toBe('expired');
      const late = await shop.payWithToken(expired.placed, 'success').expect(409);
      expect(problem(late).code).toBe('ORDER_EXPIRED');
      expect(await attempts(expired.id)).toHaveLength(0);
    });

    it('is enforced by the database: a second succeeded attempt cannot be inserted', async () => {
      const { customer, placed, id } = await placeScenario();
      await shop.payWithToken(placed).expect(200);
      await expect(
        shop.database.pool.query(
          `insert into payment_attempts (order_id, customer_id, amount_minor, currency, outcome, provider)
           values ($1, $2, 1, 'GBP', 'succeeded', 'mock')`,
          [id, customer.id],
        ),
      ).rejects.toMatchObject({ code: '23505' });
      // A failed attempt is not limited.
      await shop.database.pool.query(
        `insert into payment_attempts (order_id, customer_id, amount_minor, currency, outcome, failure_reason, provider)
         values ($1, $2, 1, 'GBP', 'failed', 'card_declined', 'mock')`,
        [id, customer.id],
      );
    });

    it('lets only the owner or the holder of the private link pay', async () => {
      const { customer, placed, id } = await placeScenario();
      const other = await shop.newCustomer();
      const pay = (headers: Record<string, string>) =>
        shop
          .http()
          .post(`/api/orders/${id}/pay`)
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .set(headers)
          .send({ simulate: 'success' });

      await pay({}).expect(404);
      await pay({ [ORDER_TOKEN_HEADER]: 'not-the-token' }).expect(404);
      await pay({ Cookie: await shop.sessionCookie('customer', other.id) }).expect(404);
      const [admin] = await shop.query('select id from admins limit 1');
      await pay({ Cookie: await shop.sessionCookie('admin', admin.id) }).expect(404);
      expect(await attempts(id)).toHaveLength(0);

      await pay({ Cookie: await shop.sessionCookie('customer', customer.id) }).expect(200);
      expect((await orderRow(id)).payment_status).toBe('paid');
      const audited = await shop.query(
        `select actor_type, actor_id from audit_logs where action = 'order.paid' and target_id = $1`,
        [id],
      );
      expect(audited[0]).toEqual({ actor_type: 'customer', actor_id: customer.id });
      expect(placed.order.id).toBe(id);
    });
  });

  describe('pay racing the expiry (AC-7)', () => {
    it('holds the order row for the whole pay call: the expiry waits, then finds the order paid', async () => {
      const { customer, product, placed, id } = await placeScenario({ coupon: true });
      const stockWhilePending = await shop.stockOf(product.id);
      await shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
        id,
      ]);
      const held = holdNextCharge();

      const pay = shop.payWithToken(placed).then((response) => response);
      await held.reached;
      let expiryDone = false;
      const expiry = lifecycle.expire(id, 'job').then((result) => {
        expiryDone = true;
        return result;
      });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(expiryDone).toBe(false);

      held.release();
      expect((await pay).status).toBe(200);
      expect(await expiry).toBe('skipped');
      expect((await orderRow(id)).payment_status).toBe('paid');
      expect(await shop.stockOf(product.id)).toBe(stockWhilePending);
      expect(await redemptionStatus(id)).toBe('consumed');
      expect((await counters(customer.id)).a).toBe(0);
    });

    it('ends in exactly one state when both run at the same moment, over many rounds', async () => {
      const outcomes = { paid: 0, expired: 0 };
      for (let round = 0; round < 14; round += 1) {
        const { customer, product, placed, id } = await placeScenario({ coupon: true });
        const stockWhilePending = await shop.stockOf(product.id);
        await shop.query(
          `update orders set expires_at = now() - interval '1 second' where id = $1`,
          [id],
        );

        const [payResponse, expiry] = await Promise.all([
          shop.payWithToken(placed).then((response) => response),
          lifecycle.expire(id, 'job'),
        ]);
        const status = (await orderRow(id)).payment_status as string;
        const succeeded = (await attempts(id)).filter((row) => row.outcome === 'succeeded');
        const counted = await counters(customer.id);

        if (status === 'paid') {
          outcomes.paid += 1;
          expect(payResponse.status).toBe(200);
          expect(expiry).toBe('skipped');
          expect(succeeded).toHaveLength(1);
          expect(counted).toEqual({ c: 1, a: 0 });
          expect(await shop.stockOf(product.id)).toBe(stockWhilePending);
          expect(await redemptionStatus(id)).toBe('consumed');
          expect(await confirmationRows(id)).toHaveLength(1);
        } else {
          outcomes.expired += 1;
          expect(status).toBe('expired');
          expect(payResponse.status).toBe(409);
          expect(problem(payResponse).code).toBe('ORDER_EXPIRED');
          expect(expiry).toBe('expired');
          expect(succeeded).toHaveLength(0);
          expect(counted).toEqual({ c: 0, a: 1 });
          expect(await shop.stockOf(product.id)).toBe(stockWhilePending + 2);
          expect(await redemptionStatus(id)).toBe('released');
          expect(await confirmationRows(id)).toHaveLength(0);
        }
      }
      expect(outcomes.paid + outcomes.expired).toBe(14);
    });
  });

  describe('the confirmation email (AC-8)', () => {
    it('arrives in Mailpit with lines, quantities, discount, VAT, total and currency, and the outbox row ends sent', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ priceList: { gbpMinor: 10000, eurMinor: 12000 } });
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer] });
      const placed = await shop.placeOrder(
        customer,
        [{ productId: product.id, quantity: 2 }],
        couponCode,
      );
      await shop.payWithToken(placed).expect(200);

      const [message] = await mailpit.waitForMessages(customer.email);
      const orderId = placed.order.id.slice(0, 8).toUpperCase();
      expect(message?.Subject).toBe(`Your Fena order ${orderId} is confirmed`);
      const text = (await mailpit.message(message!.ID)).Text;
      // 2 x 100.00 = 200.00, 10% off = 20.00, net 180.00, VAT 20% = 36.00, total 216.00.
      for (const expected of [
        product.name,
        '2 x',
        '200.00',
        '20.00',
        '36.00',
        '216.00',
        'GBP',
        couponCode,
      ]) {
        expect(text).toContain(expected);
      }
      const [outbox] = await confirmationRows(placed.order.id);
      await waitFor(async () =>
        (await confirmationRows(placed.order.id))[0].status === 'sent' ? true : undefined,
      );
      expect(outbox.to_email).toBe(customer.email);
      expect(await mailpit.messagesTo(customer.email)).toHaveLength(1);
    });

    it('keeps the order paid while the email fails and retries, and ends sent once email works again', async () => {
      await workerSettings.update('emailFailureRate', 1, { type: 'admin', id: 'test' });
      const { customer, placed, id } = await placeScenario();
      await shop.payWithToken(placed).expect(200);

      const retried = await waitFor(
        async () => {
          const [row] = await confirmationRows(id);
          return row.attempts >= 2 ? row : undefined;
        },
        { what: 'the confirmation email to be retried' },
      );
      expect(retried.status).not.toBe('sent');
      expect((await orderRow(id)).payment_status).toBe('paid');
      expect(await mailpit.messagesTo(customer.email)).toHaveLength(0);

      await workerSettings.update('emailFailureRate', 0, { type: 'admin', id: 'test' });
      await waitFor(async () =>
        (await confirmationRows(id))[0].status === 'sent' ? true : undefined,
      );
      await mailpit.waitForMessages(customer.email);
      expect((await orderRow(id)).payment_status).toBe('paid');
      expect(await mailpit.messagesTo(customer.email)).toHaveLength(1);
    });
  });

  describe('the pay rate limit (AC-14)', () => {
    it('allows 10 requests per order per minute, then answers 429 as problem details, per order', async () => {
      const limited = await placeScenario();
      const other = await placeScenario();
      for (let request = 0; request < 10; request += 1) {
        await shop.payWithToken(limited.placed, 'failure').expect(200);
      }
      const refused = await shop.payWithToken(limited.placed, 'failure').expect(429);
      expect(problem(refused)).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
      expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
      expect(refused.headers['content-type']).toContain('application/problem+json');
      expect(await attempts(limited.id)).toHaveLength(10);

      // Another order is not affected, and neither is a different client IP of the same order.
      await shop.payWithToken(other.placed, 'failure').expect(200);
    });

    it('does not count requests of someone who may not pay the order', async () => {
      const { placed, id } = await placeScenario();
      for (let request = 0; request < 12; request += 1) {
        await shop
          .http()
          .post(`/api/orders/${id}/pay`)
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .send({ simulate: 'failure' })
          .expect(404);
      }
      await shop.payWithToken(placed, 'failure').expect(200);
    });
  });

  describe('My payments (AC-13)', () => {
    it("lists the logged in customer's attempts newest first, and nobody else's", async () => {
      const first = await placeScenario();
      await shop.payWithToken(first.placed, 'failure').expect(200);
      const second = await shop.placeOrder(first.customer, [
        { productId: first.product.id, quantity: 1 },
      ]);
      await shop.payWithToken(second, 'success').expect(200);
      const stranger = await placeScenario();
      await shop.payWithToken(stranger.placed, 'success').expect(200);

      const cookie = await shop.sessionCookie('customer', first.customer.id);
      const body = paymentListResponseSchema.parse(
        (await shop.http().get('/api/payments').set('Cookie', cookie).expect(200)).body,
      );
      expect(body.hasMore).toBe(false);
      expect(body.payments.map((attempt) => [attempt.orderId, attempt.outcome])).toEqual([
        [second.order.id, 'succeeded'],
        [first.id, 'failed'],
      ]);
      expect(body.payments[0]).toMatchObject({
        amountMinor: second.order.totalMinor,
        currency: 'GBP',
        reason: null,
      });
      expect(body.payments[1]?.reason).not.toBeNull();
      expect(JSON.stringify(body)).not.toContain(stranger.id);
    });

    it('needs a customer session: 401 for a visitor, 403 for an admin', async () => {
      await shop.http().get('/api/payments').expect(401);
      const [admin] = await shop.query('select id from admins limit 1');
      await shop
        .http()
        .get('/api/payments')
        .set('Cookie', await shop.sessionCookie('admin', admin.id))
        .expect(403);
    });
  });
});
