import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ACCOUNT_SUSPENDED_MESSAGE,
  adminCustomerResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  LOGIN_SUSPENDED_MESSAGE,
  meResponseSchema,
  problemDetailsSchema,
  quoteSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import { SessionService } from '../../src/modules/auth';
import { OutboxService } from '../../src/modules/notifications';
import { OrderLifecycleService } from '../../src/modules/orders';
import { seedSettings } from '../../src/modules/settings';

type Customer = Awaited<ReturnType<ShopHarness['newCustomer']>>;

describe('account suspension', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let adminId: string;
  let lifecycle: OrderLifecycleService;
  let transactions: TransactionRunner;
  let sessions: SessionService;
  let outbox: OutboxService;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const admin = (verb: 'get' | 'post' | 'patch' | 'delete', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const suspend = (customerId: string, reason = 'Chargeback pending') =>
    admin('post', `/api/admin/customers/${customerId}/suspend`).send({ reason });
  const unsuspend = (customerId: string) =>
    admin('post', `/api/admin/customers/${customerId}/unsuspend`).send({});
  const askForLink = (email: string, ip: string = shop.freshIp()) =>
    shop.http().post('/api/auth/customer/login-link').set('X-Forwarded-For', ip).send({ email });
  const statusOf = async (customerId: string) =>
    (await shop.query('select status from customers where id = $1', [customerId]))[0]
      .status as string;
  const liveSessions = (customerId: string) =>
    shop.count(
      'select count(*) n from sessions where subject_id = $1 and kind = $2 and revoked_at is null',
      [customerId, 'customer'],
    );
  const auditRows = (customerId: string, action: string) =>
    shop.query(
      `select actor_type, actor_id, metadata from audit_logs
       where target_type = 'customer' and target_id = $1 and action = $2 order by id`,
      [customerId, action],
    );

  /** A guest quote request as the checkout sends it. */
  const quote = (customer: Customer, productId: string, cookie?: string) => {
    const request = shop
      .http()
      .post('/api/orders/quote')
      .set('X-Forwarded-For', shop.freshIp())
      .send(
        cookie
          ? { items: [{ productId, quantity: 1 }] }
          : { email: customer.email, items: [{ productId, quantity: 1 }] },
      );
    return cookie ? request.set('Cookie', cookie) : request;
  };

  /**
   * Holds the customer row `FOR UPDATE` in a transaction, so a test can queue a request behind
   * it, then runs `whileHeld` in that transaction once released: what an admin action does.
   */
  const holdCustomer = async (customerId: string, whileHeld: () => Promise<void>) => {
    let release: () => void = () => undefined;
    const hold = new Promise<void>((resolve) => (release = resolve));
    let locked: () => void = () => undefined;
    const lockTaken = new Promise<void>((resolve) => (locked = resolve));
    const done = transactions.run(async () => {
      await shop.customers.lockForEdit(customerId);
      locked();
      await hold;
      await whileHeld();
    });
    await lockTaken;
    return { release, done };
  };
  const pause = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));
  const linkTokenFor = async (customer: Customer) => {
    await askForLink(customer.email).expect(202);
    const [row] = await shop.query(
      `select variables->>'link' as link from email_outbox where target_type = 'customer' and target_id = $1 and type = 'magic_link'`,
      [customer.id],
    );
    return new URLSearchParams(new URL(row.link).hash.slice(1)).get('token') as string;
  };
  const openSession = (token: string) =>
    shop
      .http()
      .post('/api/auth/customer/session')
      .set('X-Forwarded-For', shop.freshIp())
      .send({ token });

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    lifecycle = api.get(OrderLifecycleService, { strict: false });
    transactions = api.get(TransactionRunner);
    sessions = api.get(SessionService, { strict: false });
    outbox = api.get(OutboxService, { strict: false });
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('the admin action', () => {
    it('suspends with a required reason, audits before and after, and ends every session in the same step', async () => {
      const customer = await shop.newCustomer();
      const cookies = [
        await shop.sessionCookie('customer', customer.id),
        await shop.sessionCookie('customer', customer.id),
      ];
      expect(await liveSessions(customer.id)).toBe(2);

      for (const body of [{}, { reason: '   ' }, { reason: 'x'.repeat(501) }]) {
        await admin('post', `/api/admin/customers/${customer.id}/suspend`).send(body).expect(400);
      }
      expect(await statusOf(customer.id)).toBe('active');
      expect(await liveSessions(customer.id)).toBe(2);

      const response = await suspend(customer.id, '  Chargeback pending  ').expect(200);
      expect(adminCustomerResponseSchema.parse(response.body).customer).toMatchObject({
        status: 'suspended',
        suspensionReason: 'Chargeback pending',
      });
      expect(await liveSessions(customer.id)).toBe(0);
      for (const cookie of cookies) {
        const me = await shop.http().get('/api/auth/me').set('Cookie', cookie).expect(200);
        expect(meResponseSchema.parse(me.body).user).toBeNull();
        await shop.http().get('/api/account').set('Cookie', cookie).expect(401);
      }

      const [row] = await auditRows(customer.id, 'customer.suspended');
      expect(row).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      expect(row?.metadata.changes).toEqual({
        status: { from: 'active', to: 'suspended' },
        suspensionReason: { from: null, to: 'Chargeback pending' },
      });
    });

    it('lifts a suspension with its own audit row, and refuses a state it is not in', async () => {
      const customer = await shop.newCustomer();
      await unsuspend(customer.id).expect(409);
      await suspend(customer.id).expect(200);
      expect(problem(await suspend(customer.id).expect(409)).code).toBe(
        'CUSTOMER_ALREADY_SUSPENDED',
      );

      const response = await unsuspend(customer.id).expect(200);
      expect(adminCustomerResponseSchema.parse(response.body).customer).toMatchObject({
        status: 'active',
        suspensionReason: null,
        suspendedAt: null,
      });
      expect(problem(await unsuspend(customer.id).expect(409)).code).toBe('CUSTOMER_NOT_SUSPENDED');
      const [row] = await auditRows(customer.id, 'customer.unsuspended');
      expect(row?.metadata.changes).toEqual({
        status: { from: 'suspended', to: 'active' },
        suspensionReason: { from: 'Chargeback pending', to: null },
      });
    });

    it('answers 404 for an unknown customer and is for admins only', async () => {
      await suspend(randomUUID()).expect(404);
      await suspend('not-a-uuid').expect(404);
      const customer = await shop.newCustomer();
      const customerCookie = await shop.sessionCookie('customer', customer.id);
      await shop
        .http()
        .post(`/api/admin/customers/${customer.id}/suspend`)
        .set('Cookie', customerCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({ reason: 'No' })
        .expect(403);
      await shop
        .http()
        .post(`/api/admin/customers/${customer.id}/unsuspend`)
        .set('X-Forwarded-For', shop.freshIp())
        .send({})
        .expect(401);
      expect(await statusOf(customer.id)).toBe('active');
    });

    it('lists the status, filters by it and shows a suspended customer with the reason', async () => {
      const customer = await shop.newCustomer();
      await suspend(customer.id, 'Fraud review').expect(200);
      const list = await admin('get', '/api/admin/customers')
        .query({ status: 'suspended', search: customer.email })
        .expect(200);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({
        id: customer.id,
        status: 'suspended',
        suspensionReason: 'Fraud review',
      });
      const active = await admin('get', '/api/admin/customers')
        .query({ status: 'active', search: customer.email })
        .expect(200);
      expect(active.body.items).toEqual([]);
      await admin('get', '/api/admin/customers').query({ status: 'gone' }).expect(400);
    });
  });

  describe('login', () => {
    it('answers a suspended email exactly like an active and an unknown one, with a notice instead of a link and no token', async () => {
      const active = await shop.newCustomer();
      const suspended = await shop.newCustomer();
      await suspend(suspended.id).expect(200);
      const unknown = `nobody-${randomUUID()}@example.com`;

      const answers = [];
      for (const email of [active.email, suspended.email, unknown]) {
        const startedAt = performance.now();
        const response = await askForLink(email).expect(202);
        answers.push({ status: response.status, text: response.text, type: response.type });
        expect(performance.now() - startedAt).toBeGreaterThanOrEqual(390);
      }
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[2]).toEqual(answers[0]);

      expect(
        await shop.count('select count(*) n from login_tokens where subject_id = $1', [
          suspended.id,
        ]),
      ).toBe(0);
      expect(
        await shop.count('select count(*) n from login_tokens where subject_id = $1', [active.id]),
      ).toBe(1);
      const outbox = await shop.query(
        `select type, to_email, variables from email_outbox where target_type = 'customer' and target_id = $1`,
        [suspended.id],
      );
      expect(outbox).toEqual([
        {
          type: 'account_suspended',
          to_email: suspended.email,
          variables: { name: suspended.name },
        },
      ]);
    });

    it('sends the suspended notice once per suspension, however often the link is asked for', async () => {
      const suspended = await shop.newCustomer();
      await suspend(suspended.id).expect(200);
      const notices = () =>
        shop.count(
          `select count(*) n from email_outbox where type = 'account_suspended' and target_id = $1`,
          [suspended.id],
        );
      for (let request = 0; request < 3; request += 1)
        await askForLink(suspended.email).expect(202);
      expect(await notices()).toBe(1);

      await unsuspend(suspended.id).expect(200);
      await suspend(suspended.id).expect(200);
      await askForLink(suspended.email).expect(202);
      expect(await notices()).toBe(2);
    });

    it('counts a suspended email against the same rate limits as any other', async () => {
      const suspended = await shop.newCustomer();
      await suspend(suspended.id).expect(200);
      const unknown = `nobody-${randomUUID()}@example.com`;
      for (const email of [suspended.email, unknown]) {
        for (let request = 0; request < 5; request += 1) await askForLink(email).expect(202);
        const refused = await askForLink(email).expect(429);
        expect(problem(refused).code).toBe('RATE_LIMITED');
        expect(refused.headers['retry-after']).toBeDefined();
      }
    });

    it('refuses an older link of a suspended account with the suspended text and opens no session', async () => {
      const customer = await shop.newCustomer();
      await askForLink(customer.email).expect(202);
      const [row] = await shop.query(
        `select variables->>'link' as link from email_outbox where target_type = 'customer' and target_id = $1 and type = 'magic_link'`,
        [customer.id],
      );
      const token = new URLSearchParams(new URL(row.link).hash.slice(1)).get('token') as string;

      await suspend(customer.id).expect(200);
      const refused = await shop
        .http()
        .post('/api/auth/customer/session')
        .set('X-Forwarded-For', shop.freshIp())
        .send({ token })
        .expect(401);
      expect(problem(refused)).toMatchObject({
        code: 'LOGIN_ACCOUNT_SUSPENDED',
        detail: LOGIN_SUSPENDED_MESSAGE,
      });
      expect(refused.headers['set-cookie']).toBeUndefined();
      expect(await liveSessions(customer.id)).toBe(0);
      expect(
        await shop.count(
          `select count(*) n from audit_logs where action = 'auth.login_failed' and metadata->>'reason' = 'LOGIN_ACCOUNT_SUSPENDED'`,
        ),
      ).toBeGreaterThanOrEqual(1);
    });

    it('opens no session when the suspension commits while the link is being opened', async () => {
      const customer = await shop.newCustomer();
      const token = await linkTokenFor(customer);
      const held = await holdCustomer(customer.id, async () => {
        await shop.customers.suspend(customer.id, 'Chargeback pending', {
          type: 'admin',
          id: adminId,
        });
        await sessions.revokeAll({ kind: 'customer', id: customer.id });
      });

      const opening = openSession(token).then((response) => response);
      await pause();
      held.release();
      await held.done;

      const refused = await opening;
      expect(refused.status).toBe(401);
      expect(problem(refused).code).toBe('LOGIN_ACCOUNT_SUSPENDED');
      expect(refused.headers['set-cookie']).toBeUndefined();
      expect(await liveSessions(customer.id)).toBe(0);
    });

    it('opens no session when a deletion commits while the link is being opened', async () => {
      const customer = await shop.newCustomer();
      const token = await linkTokenFor(customer);
      const held = await holdCustomer(customer.id, async () => {
        await shop.customers.markDeleted(customer.id, { type: 'admin', id: adminId });
        await sessions.revokeAll({ kind: 'customer', id: customer.id });
      });

      const opening = openSession(token).then((response) => response);
      await pause();
      held.release();
      await held.done;

      const refused = await opening;
      expect(refused.status).toBe(401);
      expect(problem(refused).code).toBe('LOGIN_LINK_INVALID');
      expect(await liveSessions(customer.id)).toBe(0);
    });
  });

  describe('a login link requested while the account is deleted', () => {
    it('queues no email and no token when the deletion commits after the account was read', async () => {
      const customer = await shop.newCustomer();
      const held = await holdCustomer(customer.id, async () => {
        await shop.customers.markDeleted(customer.id, { type: 'admin', id: adminId });
        await outbox.anonymiseFor(
          { customerId: customer.id, orderIds: [], emails: [customer.email] },
          { email: `deleted-${customer.id}@deleted.invalid`, name: 'Deleted customer' },
        );
      });

      let settled = false;
      const asking = askForLink(customer.email).then((response) => {
        settled = true;
        return response;
      });
      await pause();
      expect(settled).toBe(false);
      held.release();
      await held.done;

      expect((await asking).status).toBe(202);
      expect(
        await shop.count('select count(*) n from login_tokens where subject_id = $1', [
          customer.id,
        ]),
      ).toBe(0);
      expect(
        await shop.count(
          `select count(*) n from email_outbox
           where to_email = $1 or (target_type = 'customer' and target_id = $2)`,
          [customer.email, customer.id],
        ),
      ).toBe(0);
    });
  });

  describe('ordering', () => {
    it('refuses quote, order and payment with 403 ACCOUNT_SUSPENDED and the neutral text, also for a guest with that email', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 20 });
      const items = [{ productId: product.id, quantity: 1 }];
      const body = { email: customer.email, items };
      const fresh = quoteSchema.parse((await quote(customer, product.id).expect(200)).body);
      const placed = await shop.placeOrder(customer, items);

      await suspend(customer.id).expect(200);
      const stale = await shop.sessionCookie('customer', customer.id);

      const refusals = [
        await quote(customer, product.id).expect(403),
        await quote(customer, product.id, stale).expect(403),
        await shop
          .http()
          .post('/api/orders')
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .send({ ...body, fingerprint: fresh.fingerprint })
          .expect(403),
        await shop
          .http()
          .post('/api/orders')
          .set('Cookie', stale)
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .send({ items, fingerprint: fresh.fingerprint })
          .expect(403),
        await shop.payWithToken(placed).expect(403),
        await shop
          .http()
          .post(`/api/orders/${placed.order.id}/pay`)
          .set('Cookie', stale)
          .set('X-Forwarded-For', shop.freshIp())
          .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
          .send({ simulate: 'success' })
          .expect(403),
      ];
      for (const response of refusals) {
        expect(problem(response)).toMatchObject({
          code: 'ACCOUNT_SUSPENDED',
          detail: ACCOUNT_SUSPENDED_MESSAGE,
          status: 403,
        });
      }
      expect(
        await shop.count('select count(*) n from orders where customer_id = $1', [customer.id]),
      ).toBe(1);
      expect(
        await shop.count('select count(*) n from payment_attempts where order_id = $1', [
          placed.order.id,
        ]),
      ).toBe(0);
    });

    it('refuses an order when the suspension commits while it is priced, and writes nothing', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 5 });
      const held = await holdCustomer(customer.id, async () => {
        await shop.customers.suspend(customer.id, 'Chargeback pending', {
          type: 'admin',
          id: adminId,
        });
      });

      const placing = shop
        .postOrder(customer, [{ productId: product.id, quantity: 1 }])
        .then((response) => response);
      await pause();
      held.release();
      await held.done;

      const refused = await placing;
      expect(refused.status).toBe(403);
      expect(problem(refused)).toMatchObject({
        code: 'ACCOUNT_SUSPENDED',
        detail: ACCOUNT_SUSPENDED_MESSAGE,
      });
      expect(
        await shop.count('select count(*) n from orders where customer_id = $1', [customer.id]),
      ).toBe(0);
      expect(await shop.stockOf(product.id)).toBe(5);
    });

    it('orders and pays again after the suspension is lifted', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 20 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      await suspend(customer.id).expect(200);
      await shop.payWithToken(placed).expect(403);
      await unsuspend(customer.id).expect(200);
      await shop.payWithToken(placed).expect(200);
      await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
    });

    it('lets an order waiting for payment expire as usual', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
      await suspend(customer.id).expect(200);
      await shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
        placed.order.id,
      ]);
      expect(await lifecycle.expire(placed.order.id, 'sweeper')).toBe('expired');
      expect(
        (
          await shop.query('select payment_status s from orders where id = $1', [placed.order.id])
        )[0].s,
      ).toBe('expired');
      expect(await shop.stockOf(product.id)).toBe(5);
    });

    it('lets an open refund continue for the admin', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      await shop.payWithToken(placed).expect(200);
      const cookie = await shop.sessionCookie('customer', customer.id);
      const requested = await shop
        .http()
        .post(`/api/orders/${placed.order.id}/refund`)
        .set('Cookie', cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({})
        .expect(201);

      await suspend(customer.id).expect(200);
      const approved = await admin('post', `/api/admin/refunds/${requested.body.refund.id}/approve`)
        .send({})
        .expect(200);
      expect(approved.body.refund.status).toBe('approved');
    });
  });
});
