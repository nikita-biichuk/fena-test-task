import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adminCustomerResponseSchema,
  DELETED_CUSTOMER_NAME,
  normalizeEmail,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import { OrderLifecycleService } from '../../src/modules/orders';
import { seedSettings } from '../../src/modules/settings';

type Customer = Awaited<ReturnType<ShopHarness['newCustomer']>>;

describe('account deletion is anonymisation', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let adminId: string;
  let transactions: TransactionRunner;
  let lifecycle: OrderLifecycleService;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const admin = (verb: 'get' | 'post' | 'patch' | 'delete', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const selfDelete = (cookie: string, body: object) =>
    shop
      .http()
      .delete('/api/account')
      .set('Cookie', cookie)
      .set('X-Forwarded-For', shop.freshIp())
      .send(body);
  const rowOf = async (customerId: string) =>
    (await shop.query('select * from customers where id = $1', [customerId]))[0];
  const paidOrder = async (customer: Customer) => {
    const product = await shop.newProduct({ inStock: 20 });
    const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
    await shop.payWithToken(placed).expect(200);
    return placed;
  };
  const openRefund = (orderId: string, customerId: string, total: number, status = 'requested') =>
    shop.query(
      `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at)
       values ($1, $2, $3, 'GBP', $4, case when $4 = 'rejected' then 'No' end,
               case when $4 = 'requested' then null else now() end)`,
      [orderId, customerId, total, status],
    );

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    transactions = api.get(TransactionRunner);
    lifecycle = api.get(OrderLifecycleService, { strict: false });
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('what a deletion changes and keeps', () => {
    it('anonymises the customer, the order emails, the outbox rows, the sessions and the coupons, and keeps the books', async () => {
      const customer = await shop.newCustomer();
      const stranger = await shop.newCustomer();
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer, stranger] });
      const product = await shop.newProduct({ inStock: 20 });
      const placed = await shop.placeOrder(
        customer,
        [{ productId: product.id, quantity: 2 }],
        couponCode,
      );
      await shop.payWithToken(placed).expect(200);
      const strangerOrder = await shop.placeOrder(stranger, [
        { productId: product.id, quantity: 1 },
      ]);
      await shop.payWithToken(strangerOrder).expect(200);
      const cookie = await shop.sessionCookie('customer', customer.id);
      await shop.sessionCookie('customer', customer.id);

      // A sent and rendered email that names the customer, and a login link that was never sent.
      await shop.query(
        `update email_outbox set status = 'sent', subject = 'Order paid for Ada Buyer', body_html = '<p>Hello Ada Buyer</p>',
           body_text = 'Hello Ada Buyer', rendered_at = now(), sent_at = now()
         where target_type = 'order' and target_id = $1`,
        [placed.order.id],
      );
      await shop
        .http()
        .post('/api/auth/customer/login-link')
        .set('X-Forwarded-For', shop.freshIp())
        .send({ email: customer.email })
        .expect(202);
      const before = {
        order: (await shop.query('select * from orders where id = $1', [placed.order.id]))[0],
        redemption: await shop.count(
          'select count(*) n from coupon_redemptions where order_id = $1',
          [placed.order.id],
        ),
        attempts: await shop.count('select count(*) n from payment_attempts where order_id = $1', [
          placed.order.id,
        ]),
        counters: (await rowOf(customer.id)).completed_orders_count,
      };
      expect(before.counters).toBe(1);

      await selfDelete(cookie, { email: customer.email.toUpperCase() }).expect(204);

      const placeholder = `deleted-${customer.id}@deleted.invalid`;
      const deleted = await rowOf(customer.id);
      expect(deleted).toMatchObject({
        name: DELETED_CUSTOMER_NAME,
        email: placeholder,
        status: 'deleted',
        suspension_reason: null,
        completed_orders_count: before.counters,
      });
      expect(normalizeEmail(deleted.email)).toBe(deleted.email);

      const order = (await shop.query('select * from orders where id = $1', [placed.order.id]))[0];
      expect(order.customer_email).toBe(placeholder);
      expect({ ...order, customer_email: null, updated_at: null }).toEqual({
        ...before.order,
        customer_email: null,
        updated_at: null,
      });
      expect(
        await shop.count('select count(*) n from coupon_redemptions where order_id = $1', [
          placed.order.id,
        ]),
      ).toBe(before.redemption);
      expect(
        await shop.count('select count(*) n from payment_attempts where order_id = $1', [
          placed.order.id,
        ]),
      ).toBe(before.attempts);
      expect(
        await shop.count('select count(*) n from order_lines where order_id = $1', [
          placed.order.id,
        ]),
      ).toBe(1);

      const rows = await shop.query(
        `select * from email_outbox where (target_type = 'customer' and target_id = $1) or (target_type = 'order' and target_id = $2)`,
        [customer.id, placed.order.id],
      );
      expect(rows.length).toBeGreaterThanOrEqual(2);
      for (const row of rows) {
        expect(row.to_email).toBe(placeholder);
        expect(JSON.stringify(row)).not.toContain('Ada Buyer');
        expect(JSON.stringify(row)).not.toContain(customer.email);
        expect(row.variables.name).toBe(DELETED_CUSTOMER_NAME);
        if (row.type === 'magic_link') expect(row.variables.link).not.toContain('token=');
      }
      const strangerRows = await shop.query(`select * from email_outbox where to_email = $1`, [
        stranger.email,
      ]);
      expect(strangerRows.length).toBeGreaterThanOrEqual(1);
      expect(
        (
          await shop.query('select customer_email from orders where id = $1', [
            strangerOrder.order.id,
          ])
        )[0].customer_email,
      ).toBe(stranger.email);

      expect(
        await shop.count(
          'select count(*) n from sessions where subject_id = $1 and revoked_at is null',
          [customer.id],
        ),
      ).toBe(0);
      expect(
        await shop.count('select count(*) n from customer_coupons where customer_id = $1', [
          customer.id,
        ]),
      ).toBe(0);
      expect(
        await shop.count('select count(*) n from customer_coupons where customer_id = $1', [
          stranger.id,
        ]),
      ).toBe(1);
      await shop.http().get('/api/account').set('Cookie', cookie).expect(401);
    });

    it('writes an audit row with the status change only, no name or email', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      await selfDelete(cookie, { email: customer.email }).expect(204);
      const rows = await shop.query(
        `select actor_type, actor_id, category, metadata from audit_logs where target_type = 'customer' and target_id = $1 and action = 'customer.deleted'`,
        [customer.id],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ actor_type: 'customer', actor_id: customer.id });
      expect(rows[0].metadata.changes).toEqual({ status: { from: 'active', to: 'deleted' } });
      expect(JSON.stringify(rows[0])).not.toContain(customer.email);
      expect(JSON.stringify(rows[0])).not.toContain('Ada Buyer');
    });

    it('answers a login request for the old email like an unknown email', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      await selfDelete(cookie, { email: customer.email }).expect(204);

      const ask = (email: string) =>
        shop
          .http()
          .post('/api/auth/customer/login-link')
          .set('X-Forwarded-For', shop.freshIp())
          .send({ email });
      const old = await ask(customer.email).expect(202);
      const unknown = await ask(`nobody-${randomUUID()}@example.com`).expect(202);
      expect({ status: old.status, text: old.text }).toEqual({
        status: unknown.status,
        text: unknown.text,
      });
      expect(
        await shop.count('select count(*) n from login_tokens where subject_id = $1', [
          customer.id,
        ]),
      ).toBe(0);
      expect(
        await shop.count(
          `select count(*) n from email_outbox where type = 'magic_link' and to_email = $1`,
          [customer.email],
        ),
      ).toBe(0);
      // The same email can sign up again as a new account.
      const again = await shop.customers.upsertByEmail({
        name: 'New Person',
        email: customer.email,
        deliveryCountry: 'GB',
        orderCurrency: 'GBP',
      });
      expect(again.id).not.toBe(customer.id);
    });
  });

  describe('the confirmation and the refusals', () => {
    it('needs the own email typed, and changes nothing without it', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      for (const body of [{}, { email: '' }]) await selfDelete(cookie, body).expect(400);
      const wrong = await selfDelete(cookie, { email: 'someone-else@example.com' }).expect(422);
      expect(problem(wrong).code).toBe('ACCOUNT_EMAIL_MISMATCH');
      expect((await rowOf(customer.id)).status).toBe('active');
      expect(
        await shop.count(
          'select count(*) n from sessions where subject_id = $1 and revoked_at is null',
          [customer.id],
        ),
      ).toBe(1);
      await shop
        .http()
        .delete('/api/account')
        .set('X-Forwarded-For', shop.freshIp())
        .send({ email: customer.email })
        .expect(401);
      await shop
        .http()
        .delete('/api/account')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({ email: customer.email })
        .expect(403);
    });

    it('is refused with 409 while an order waits for payment, naming that order, then allowed once it is paid', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);

      const refused = await selfDelete(cookie, { email: customer.email }).expect(409);
      expect(problem(refused)).toMatchObject({
        code: 'CUSTOMER_HAS_PENDING_ORDER',
        pendingOrderId: placed.order.id,
      });
      const byAdmin = await admin('delete', `/api/admin/customers/${customer.id}`).expect(409);
      expect(problem(byAdmin).code).toBe('CUSTOMER_HAS_PENDING_ORDER');
      expect(await rowOf(customer.id)).toMatchObject({ status: 'active', email: customer.email });
      expect(
        (
          await shop.query('select customer_email e from orders where id = $1', [placed.order.id])
        )[0].e,
      ).toBe(customer.email);

      await shop.payWithToken(placed).expect(200);
      await selfDelete(cookie, { email: customer.email }).expect(204);
    });

    it('is refused with 409 while a refund is not refunded or rejected, and allowed for those two', async () => {
      for (const status of ['requested', 'approved', 'processing', 'refund_failed']) {
        const customer = await shop.newCustomer();
        const placed = await paidOrder(customer);
        const processing = status === 'processing' || status === 'refund_failed';
        await shop.query(
          `insert into refunds (order_id, customer_id, amount_minor, currency, status, decided_at, simulated_outcome, failure_reason, processing_started_at)
           values ($1, $2, $3, 'GBP', $4, case when $4 = 'requested' then null else now() end,
                   case when $5 then 'failure' end, case when $4 = 'refund_failed' then 'processing_error' end,
                   case when $4 = 'processing' then now() end)`,
          [placed.order.id, customer.id, placed.order.totalMinor, status, processing],
        );
        const cookie = await shop.sessionCookie('customer', customer.id);
        const refused = await selfDelete(cookie, { email: customer.email }).expect(409);
        expect(problem(refused).code, status).toBe('CUSTOMER_HAS_OPEN_REFUND');
        expect((await rowOf(customer.id)).status).toBe('active');
      }

      for (const status of ['rejected', 'refunded']) {
        const customer = await shop.newCustomer();
        const placed = await paidOrder(customer);
        if (status === 'rejected') {
          await openRefund(placed.order.id, customer.id, placed.order.totalMinor, 'rejected');
        } else {
          await shop.query(
            `insert into refunds (order_id, customer_id, amount_minor, currency, status, decided_at, simulated_outcome, completed_at, provider_reference)
             values ($1, $2, $3, 'GBP', 'refunded', now(), 'success', now(), 'ref')`,
            [placed.order.id, customer.id, placed.order.totalMinor],
          );
        }
        const cookie = await shop.sessionCookie('customer', customer.id);
        await selfDelete(cookie, { email: customer.email }).expect(204);
        expect(
          await shop.count('select count(*) n from refunds where customer_id = $1', [customer.id]),
        ).toBe(1);
      }
    });

    it('waits for an order being paid or expired, which holds its row first, then judges it', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 5 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      const cookie = await shop.sessionCookie('customer', customer.id);

      let release: () => void = () => undefined;
      const hold = new Promise<void>((resolve) => (release = resolve));
      let locked: () => void = () => undefined;
      const lockTaken = new Promise<void>((resolve) => (locked = resolve));
      const holder = transactions.run(async () => {
        await lifecycle.lockForRefund(placed.order.id);
        locked();
        await hold;
      });
      await lockTaken;

      let settled = false;
      const deleting = selfDelete(cookie, { email: customer.email }).then((response) => {
        settled = true;
        return response;
      });
      await new Promise((resolve) => setTimeout(resolve, 600));
      expect(settled).toBe(false);
      release();
      await holder;
      expect((await deleting).status).toBe(409);
    });
  });

  describe('the admin deletion', () => {
    it('anonymises with the admin as the actor, then shows the account as read only', async () => {
      const customer = await shop.newCustomer();
      await paidOrder(customer);
      const response = await admin('delete', `/api/admin/customers/${customer.id}`).expect(200);
      expect(adminCustomerResponseSchema.parse(response.body).customer).toMatchObject({
        id: customer.id,
        name: DELETED_CUSTOMER_NAME,
        email: `deleted-${customer.id}@deleted.invalid`,
        status: 'deleted',
        completedOrdersCount: 1,
      });
      const [audit] = await shop.query(
        `select actor_type, actor_id, metadata from audit_logs where target_type = 'customer' and target_id = $1 and action = 'customer.deleted'`,
        [customer.id],
      );
      expect(audit).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      expect(audit?.metadata.changes).toEqual({ status: { from: 'active', to: 'deleted' } });

      const listed = await admin('get', '/api/admin/customers')
        .query({ status: 'deleted', search: 'Deleted customer' })
        .expect(200);
      expect(listed.body.items.map((item: { id: string }) => item.id)).toContain(customer.id);

      const edit = await admin('patch', `/api/admin/customers/${customer.id}`)
        .send({ name: 'Back again' })
        .expect(409);
      expect(problem(edit).code).toBe('CUSTOMER_DELETED');
      const suspend = await admin('post', `/api/admin/customers/${customer.id}/suspend`)
        .send({ reason: 'No' })
        .expect(409);
      expect(problem(suspend).code).toBe('CUSTOMER_DELETED');
      expect(
        problem(
          await admin('post', `/api/admin/customers/${customer.id}/unsuspend`).send({}).expect(409),
        ).code,
      ).toBe('CUSTOMER_DELETED');
      expect(
        problem(await admin('delete', `/api/admin/customers/${customer.id}`).expect(409)).code,
      ).toBe('CUSTOMER_DELETED');
      expect((await rowOf(customer.id)).name).toBe(DELETED_CUSTOMER_NAME);
    });

    it('deletes a suspended account too, dropping the reason with the other personal data', async () => {
      const customer = await shop.newCustomer();
      await admin('post', `/api/admin/customers/${customer.id}/suspend`)
        .send({ reason: 'Ada Buyer was rude' })
        .expect(200);
      await admin('delete', `/api/admin/customers/${customer.id}`).expect(200);
      expect(await rowOf(customer.id)).toMatchObject({
        status: 'deleted',
        suspension_reason: null,
        suspended_at: null,
      });
    });

    it('is for admins only and answers 404 for an unknown account', async () => {
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      await shop
        .http()
        .delete(`/api/admin/customers/${customer.id}`)
        .set('Cookie', cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(403);
      await admin('delete', `/api/admin/customers/${randomUUID()}`).expect(404);
      await admin('delete', '/api/admin/customers/not-a-uuid').expect(404);
      expect((await rowOf(customer.id)).status).toBe('active');
    });
  });
});
