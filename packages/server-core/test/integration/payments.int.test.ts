import 'reflect-metadata';
import { createHash, randomUUID } from 'node:crypto';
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
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import {
  EMAIL_JOB_OPTIONS,
  OutboxService,
  seedEmailTemplates,
} from '../../src/modules/notifications';
import { OrderLifecycleService } from '../../src/modules/orders';
import { IdempotencyService } from '../../src/infrastructure/idempotency';
import { PaymentProvider } from '../../src/modules/payments';
import { seedSettings, SettingsService } from '../../src/modules/settings';

/** The stored fingerprint of a one key body: the SHA-256 of its JSON, as the idempotency store computes it. */
const requestHash = (body: object) =>
  createHash('sha256').update(JSON.stringify(body)).digest('hex');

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
    // The worker sends emails only: no expiry consumer and no sweeper, so a tick can never expire an order under a test.
    environment = await createTestEnvironment({
      TRUST_PROXY: 'true',
      WORKER_QUEUES: 'email,outbox-relay',
    });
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
    await seedAdminAccounts(db);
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

    // A request that died after its claim committed: the row is in progress, with a lease.
    const leftBehind = (orderId: string, key: string, body: object, leaseSql: string) =>
      shop.query(
        `insert into idempotency_keys (endpoint, resource_id, key, request_hash, status, lease_token, locked_until, expires_at)
         values ('orders.pay', $1, $2, $3, 'in_progress', gen_random_uuid(), ${leaseSql}, now() + interval '24 hours')
         on conflict (endpoint, resource_id, key) do update set locked_until = excluded.locked_until, request_hash = excluded.request_hash`,
        [orderId, key, requestHash(body)],
      );

    it('answers 409 for a crashed claim with the same body while its lease runs, and runs the key again once the lease is over', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();

      await leftBehind(id, key, { simulate: 'success' }, `now() + interval '30 seconds'`);
      const blocked = await shop.payWithToken(placed, 'success', key).expect(409);
      expect(problem(blocked).code).toBe('REQUEST_IN_PROGRESS');
      expect(await attempts(id)).toHaveLength(0);

      await leftBehind(id, key, { simulate: 'success' }, `now() - interval '1 second'`);
      await shop.payWithToken(placed, 'success', key).expect(200);
      expect(await attempts(id)).toHaveLength(1);
    });

    it('never takes over a lapsed claim with a different body: 422, and the original body still runs', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      await leftBehind(id, key, { simulate: 'failure' }, `now() - interval '1 second'`);

      const reused = await shop.payWithToken(placed, 'success', key).expect(422);
      expect(problem(reused).code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await attempts(id)).toHaveLength(0);
      expect((await orderRow(id)).payment_status).toBe('pending');

      await shop.payWithToken(placed, 'failure', key).expect(200);
      expect(await attempts(id)).toHaveLength(1);
    });

    it('rolls back a request that lost its lease: the takeover wins, and exactly one payment exists', async () => {
      const { customer, placed, id } = await placeScenario({ coupon: true });
      const before = await counters(customer.id);
      const key = randomUUID();
      const leaseToken = async () =>
        (await shop.query(`select lease_token from idempotency_keys where key = $1`, [key]))[0]
          ?.lease_token as string | undefined;
      const held = holdNextCharge();

      const first = shop.payWithToken(placed, 'success', key).then((response) => response);
      await held.reached;
      const firstToken = await leaseToken();
      expect(firstToken).toBeDefined();
      // The first request ran past its lease. A second one with the same key and body takes over
      // (it then waits for the order row the first still holds).
      await shop.query(
        `update idempotency_keys set locked_until = now() - interval '1 second' where key = $1`,
        [key],
      );
      const second = shop.payWithToken(placed, 'success', key).then((response) => response);
      await waitFor(
        async () => {
          const current = await leaseToken();
          return current !== undefined && current !== firstToken ? current : undefined;
        },
        { what: 'the second request to take over the claim' },
      );

      held.release();
      const firstResponse = await first;
      expect(firstResponse.status).toBe(409);
      expect(problem(firstResponse).code).toBe('REQUEST_IN_PROGRESS');
      expect((await second).status).toBe(200);

      expect((await orderRow(id)).payment_status).toBe('paid');
      expect(await attempts(id)).toHaveLength(1);
      expect(await confirmationRows(id)).toHaveLength(1);
      expect(await counters(customer.id)).toEqual({ c: before.c + 1, a: before.a });
      expect(await redemptionStatus(id)).toBe('consumed');
      expect(await shop.query(`select status from idempotency_keys where key = $1`, [key])).toEqual(
        [{ status: 'completed' }],
      );
    });

    it('refuses to start inside a transaction, where its claim could not commit first', async () => {
      const work = vi.fn().mockResolvedValue({ status: 200, body: 'done' });
      await api.get(TransactionRunner, { strict: false }).run(async () => {
        await expect(
          api
            .get(IdempotencyService)
            .execute(
              { endpoint: 'test', resourceId: randomUUID(), key: randomUUID(), body: {} },
              work,
            ),
        ).rejects.toThrow('outside a transaction');
      });
      expect(work).not.toHaveBeenCalled();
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
    const makeDue = (id: string) =>
      shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [id]);
    const orderExpiredAudits = (id: string) =>
      shop.query(
        `select metadata from audit_logs where action = 'order.expired' and target_id = $1`,
        [id],
      );

    it('pay first: a payment that took the lock before the deadline holds it through the charge, the expiry waits, then skips', async () => {
      const { customer, product, placed, id } = await placeScenario({ coupon: true });
      const stockWhilePending = await shop.stockOf(product.id);
      // Due in 3 seconds: the pay checks the deadline at the lock (not due), then the charge is held past it.
      await shop.query(
        `update orders set expires_at = now() + interval '3 seconds' where id = $1`,
        [id],
      );
      const held = holdNextCharge();

      const pay = shop.payWithToken(placed).then((response) => response);
      await held.reached;
      await waitFor(
        async (): Promise<true | undefined> =>
          (await shop.count(
            `select count(*)::int n from orders where id = $1 and expires_at <= clock_timestamp()`,
            [id],
          )) === 1
            ? true
            : undefined,
        { what: 'the deadline to pass while the charge is held' },
      );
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
      expect(await orderExpiredAudits(id)).toHaveLength(0);
    });

    it('expiry first: a pay that waits for the expiry lock gets 409 ORDER_EXPIRED, with no attempt and its key freed', async () => {
      const { placed, id } = await placeScenario();
      await makeDue(id);
      const key = randomUUID();
      const client = await shop.database.pool.connect();
      try {
        // The expiry's guarded update, left uncommitted: it holds the order row.
        await client.query('begin');
        const updated = await client.query(
          `update orders set payment_status = 'expired', updated_at = now()
           where id = $1 and payment_status = 'pending' and expires_at <= clock_timestamp()`,
          [id],
        );
        expect(updated.rowCount).toBe(1);

        let answered = false;
        const pay = shop.payWithToken(placed, 'success', key).then((response) => {
          answered = true;
          return response;
        });
        await new Promise((resolve) => setTimeout(resolve, 500));
        expect(answered).toBe(false);

        await client.query('commit');
        const response = await pay;
        expect(response.status).toBe(409);
        expect(problem(response).code).toBe('ORDER_EXPIRED');
      } finally {
        await client.query('rollback').catch(() => undefined);
        client.release();
      }
      expect(await attempts(id)).toHaveLength(0);
      expect(
        await shop.count('select count(*)::int n from idempotency_keys where key = $1', [key]),
      ).toBe(0);
    });

    it('refuses a pay after the deadline by the database clock and expires the order right there, once', async () => {
      const { customer, product, placed, id } = await placeScenario({ coupon: true });
      const stockWhilePending = await shop.stockOf(product.id);
      await makeDue(id);
      expect((await orderRow(id)).payment_status).toBe('pending');
      const key = randomUUID();

      const late = await shop.payWithToken(placed, 'success', key).expect(409);
      expect(problem(late).code).toBe('ORDER_EXPIRED');

      expect((await orderRow(id)).payment_status).toBe('expired');
      expect(await attempts(id)).toHaveLength(0);
      expect(await shop.stockOf(product.id)).toBe(stockWhilePending + 2);
      expect(await redemptionStatus(id)).toBe('released');
      expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
      expect(await confirmationRows(id)).toHaveLength(0);
      expect(await orderExpiredAudits(id)).toEqual([{ metadata: { trigger: 'payment' } }]);

      // The same key answers the same 409, and the job, the sweeper and another pay change nothing.
      const replay = await shop.payWithToken(placed, 'success', key).expect(409);
      expect(problem(replay).code).toBe('ORDER_EXPIRED');
      expect(await lifecycle.expire(id, 'job')).toBe('skipped');
      expect(await lifecycle.expireOverdue()).toMatchObject({ expired: 0 });
      await shop.payWithToken(placed, 'failure').expect(409);
      expect(await shop.stockOf(product.id)).toBe(stockWhilePending + 2);
      expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
      expect(await orderExpiredAudits(id)).toHaveLength(1);
    });

    it('still pays an order that is not due yet', async () => {
      const { placed, id } = await placeScenario();
      await shop.query(
        `update orders set expires_at = now() + interval '30 seconds' where id = $1`,
        [id],
      );
      await shop.payWithToken(placed).expect(200);
      expect((await orderRow(id)).payment_status).toBe('paid');
    });

    it('past the deadline, pay and expiry at the same moment end in one expiry: stock, coupon and counter move once', async () => {
      for (let round = 0; round < 6; round += 1) {
        const { customer, product, placed, id } = await placeScenario({ coupon: true });
        const stockWhilePending = await shop.stockOf(product.id);
        await makeDue(id);

        const [payResponse] = await Promise.all([
          shop.payWithToken(placed).then((response) => response),
          lifecycle.expire(id, 'job'),
        ]);

        expect(payResponse.status).toBe(409);
        expect(problem(payResponse).code).toBe('ORDER_EXPIRED');
        expect((await orderRow(id)).payment_status).toBe('expired');
        expect(await attempts(id)).toHaveLength(0);
        expect(await counters(customer.id)).toEqual({ c: 0, a: 1 });
        expect(await shop.stockOf(product.id)).toBe(stockWhilePending + 2);
        expect(await redemptionStatus(id)).toBe('released');
        expect(await confirmationRows(id)).toHaveLength(0);
        expect(await orderExpiredAudits(id)).toHaveLength(1);
      }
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
      expect(message?.Subject).toBe(`Your Fena Test Task order ${orderId} is confirmed`);
      const text = (await mailpit.message(message!.ID)).Text;
      // 2 x 100.00 = 200.00, 10% off = 20.00, net 180.00, VAT 20% = 36.00, total 216.00.
      for (const expected of [
        product.name,
        '2 x',
        '£200.00',
        `Discount: £20.00 (coupon ${couponCode})`,
        '£36.00',
        'Total paid: £216.00',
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

      // Another order is not affected. The limit is per order: every request above came from a different client IP.
      await shop.payWithToken(other.placed, 'failure').expect(200);
    });

    it('does not charge the limit for a replay of a stored answer', async () => {
      const { placed, id } = await placeScenario();
      const key = randomUUID();
      await shop.payWithToken(placed, 'failure', key).expect(200);
      // Twelve retries of the same key are replays: they cost no token.
      for (let request = 0; request < 12; request += 1) {
        const replay = await shop.payWithToken(placed, 'failure', key).expect(200);
        expect(replay.headers['idempotent-replayed']).toBe('true');
      }
      // 1 of 10 tokens is spent, so nine more new requests are allowed and the tenth new one is refused.
      for (let request = 0; request < 9; request += 1) {
        await shop.payWithToken(placed, 'failure').expect(200);
      }
      await shop.payWithToken(placed, 'failure').expect(429);
      expect(await attempts(id)).toHaveLength(10);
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
      expect(body.nextCursor).toBeNull();
      expect(body.prevCursor).toBeNull();
      expect(body.items.map((attempt) => [attempt.orderId, attempt.outcome])).toEqual([
        [second.order.id, 'succeeded'],
        [first.id, 'failed'],
      ]);
      expect(body.items[0]).toMatchObject({
        amountMinor: second.order.totalMinor,
        currency: 'GBP',
        reason: null,
      });
      expect(body.items[1]?.reason).not.toBeNull();
      expect(JSON.stringify(body)).not.toContain(stranger.id);
    });

    it('pages by cursor: the next page holds the older attempts, the previous one leads back', async () => {
      const scenario = await placeScenario();
      await shop.query(
        `insert into payment_attempts (order_id, customer_id, amount_minor, currency, outcome, failure_reason, provider, created_at)
         select $1, $2, 100, 'GBP', 'failed', 'card_declined', 'mock', now() - make_interval(secs => n)
           from generate_series(1, 52) n`,
        [scenario.id, scenario.customer.id],
      );
      const cookie = await shop.sessionCookie('customer', scenario.customer.id);
      const get = (query: string) => shop.http().get(`/api/payments${query}`).set('Cookie', cookie);
      const first = paymentListResponseSchema.parse((await get('?limit=50').expect(200)).body);
      expect(first.items).toHaveLength(50);
      expect(first.prevCursor).toBeNull();
      const second = paymentListResponseSchema.parse(
        (await get(`?limit=50&cursor=${first.nextCursor}`).expect(200)).body,
      );
      expect(second.items).toHaveLength(2);
      expect(second.nextCursor).toBeNull();
      expect(new Set([...first.items, ...second.items].map((a) => a.id)).size).toBe(52);
      const back = paymentListResponseSchema.parse(
        (await get(`?limit=50&cursor=${second.prevCursor}`).expect(200)).body,
      );
      expect(back.items.map((a) => a.id)).toEqual(first.items.map((a) => a.id));
      await get('?limit=0').expect(400);
      await get('?limit=101').expect(400);
      await get('?cursor=garbage').expect(400);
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
