import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  accountOverviewSchema,
  accountResponseSchema,
  meResponseSchema,
  orderReference,
  problemDetailsSchema,
  quoteSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

type Customer = Awaited<ReturnType<ShopHarness['newCustomer']>>;

describe('the customer own account: profile, currency switch and Overview', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const asCustomer = (cookie: string) => (verb: 'get' | 'patch' | 'delete', path: string) =>
    shop.http()[verb](path).set('Cookie', cookie).set('X-Forwarded-For', shop.freshIp());
  const signedIn = async (customer: Customer) => {
    const cookie = await shop.sessionCookie('customer', customer.id);
    return { cookie, call: asCustomer(cookie) };
  };
  const cartFor = (productId: string, quantity = 1) => [{ productId, quantity }];
  const auditRows = (customerId: string) =>
    shop.query(
      `select actor_type, actor_id, metadata from audit_logs
       where target_type = 'customer' and target_id = $1 and action = 'customer.updated' order by id`,
      [customerId],
    );

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    adminCookie = (await shop.adminSession()).cookie;
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('reading and editing', () => {
    it('shows the own profile, and only to a customer', async () => {
      const customer = await shop.newCustomer();
      const { call } = await signedIn(customer);
      const response = await call('get', '/api/account').expect(200);
      expect(accountResponseSchema.parse(response.body).account).toEqual({
        name: customer.name,
        email: customer.email,
        deliveryCountry: 'GB',
        orderCurrency: 'GBP',
      });
      await shop.http().get('/api/account').set('X-Forwarded-For', shop.freshIp()).expect(401);
      await shop
        .http()
        .get('/api/account')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(403);
    });

    it('changes the name, audited with the customer as the actor and before and after values', async () => {
      const customer = await shop.newCustomer();
      const { call } = await signedIn(customer);
      const response = await call('patch', '/api/account').send({ name: '  Ada Lovelace ' });
      expect(accountResponseSchema.parse(response.body).account.name).toBe('Ada Lovelace');
      expect(response.status).toBe(200);

      const [row] = await auditRows(customer.id);
      expect(row).toMatchObject({ actor_type: 'customer', actor_id: customer.id });
      expect(row?.metadata.changes).toEqual({ name: { from: 'Ada Buyer', to: 'Ada Lovelace' } });

      await call('patch', '/api/account').send({ name: 'Ada Lovelace' }).expect(200);
      expect(await auditRows(customer.id)).toHaveLength(1);
    });

    it('never changes the email, and takes no customer ID', async () => {
      const customer = await shop.newCustomer();
      const other = await shop.newCustomer();
      const { call } = await signedIn(customer);
      for (const body of [{}, { email: 'new@example.com' }, { name: '' }, { id: other.id }]) {
        await call('patch', '/api/account').send(body).expect(400);
      }
      await call('patch', '/api/account').send({ name: 'Mine', deliveryCountry: 'FR' }).expect(400);
      expect(
        (await shop.query('select email from customers where id = $1', [customer.id]))[0].email,
      ).toBe(customer.email);
    });

    it('refuses a country or currency change with 409 and the pending order ID, but still saves the name', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 10 });
      const placed = await shop.placeOrder(customer, cartFor(product.id));
      const { call } = await signedIn(customer);

      for (const change of [{ orderCurrency: 'EUR' }, { deliveryCountry: 'IE' }]) {
        const refused = await call('patch', '/api/account').send(change).expect(409);
        expect(problem(refused)).toMatchObject({
          code: 'CUSTOMER_HAS_PENDING_ORDER',
          pendingOrderId: placed.order.id,
        });
      }
      await call('patch', '/api/account')
        .send({ name: 'Still editable', orderCurrency: 'GBP', deliveryCountry: 'GB' })
        .expect(200);

      await shop.payWithToken(placed).expect(200);
      const response = await call('patch', '/api/account')
        .send({ deliveryCountry: 'IE', orderCurrency: 'EUR' })
        .expect(200);
      expect(accountResponseSchema.parse(response.body).account).toMatchObject({
        deliveryCountry: 'IE',
        orderCurrency: 'EUR',
      });
      const changed = (await auditRows(customer.id)).map((row) =>
        Object.keys(row.metadata.changes).sort(),
      );
      expect(changed).toEqual([['name'], ['deliveryCountry', 'orderCurrency']]);
    });
  });

  describe('the currency switch', () => {
    it('shows in /auth/me and in the next quote and order, while an earlier order keeps its currency', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 10 });
      const { cookie, call } = await signedIn(customer);
      const quoteNow = async () =>
        quoteSchema.parse(
          (
            await shop
              .http()
              .post('/api/orders/quote')
              .set('Cookie', cookie)
              .set('X-Forwarded-For', shop.freshIp())
              .send({ items: cartFor(product.id) })
              .expect(200)
          ).body,
        );
      const before = await quoteNow();
      expect(before.currency).toBe('GBP');
      const first = await shop.placeOrder(customer, cartFor(product.id));
      await shop.payWithToken(first).expect(200);

      await call('patch', '/api/account').send({ orderCurrency: 'EUR' }).expect(200);
      const me = meResponseSchema.parse((await call('get', '/api/auth/me').expect(200)).body);
      expect(me.user).toMatchObject({ orderCurrency: 'EUR', deliveryCountry: 'GB' });
      const after = await quoteNow();
      expect(after.currency).toBe('EUR');
      expect(after.totalMinor).not.toBe(before.totalMinor);

      const second = await shop.placeOrder(
        { ...customer, orderCurrency: 'EUR' },
        cartFor(product.id),
      );
      expect(second.order.currency).toBe('EUR');
      expect((await call('get', `/api/orders/${first.order.id}`).expect(200)).body.currency).toBe(
        'GBP',
      );
    });

    it('turns a quote made before the switch into 409 CUSTOMER_CHANGED when it is placed', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 10 });
      const { cookie, call } = await signedIn(customer);
      const items = cartFor(product.id);
      const priced = quoteSchema.parse(
        (
          await shop
            .http()
            .post('/api/orders/quote')
            .set('Cookie', cookie)
            .set('X-Forwarded-For', shop.freshIp())
            .send({ items })
            .expect(200)
        ).body,
      );
      await call('patch', '/api/account').send({ orderCurrency: 'EUR' }).expect(200);
      const refused = await shop
        .http()
        .post('/api/orders')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .set('Idempotency-Key', randomUUID())
        .send({ items, fingerprint: priced.fingerprint });
      expect(refused.status).toBe(409);
    });
  });

  describe('the Overview', () => {
    it('counts paid orders, keeps each currency apart minus its refunds, and lists waiting orders and the latest five', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 50 });
      const { call } = await signedIn(customer);

      const empty = accountOverviewSchema.parse(
        (await call('get', '/api/account/overview').expect(200)).body,
      );
      expect(empty).toMatchObject({
        name: customer.name,
        paidOrdersCount: 0,
        spent: [],
        openRefundsCount: 0,
        pendingOrders: [],
        latestOrders: [],
      });

      const gbpPaid = await shop.placeOrder(customer, cartFor(product.id, 2));
      await shop.payWithToken(gbpPaid).expect(200);
      const gbpRefunded = await shop.placeOrder(customer, cartFor(product.id, 1));
      await shop.payWithToken(gbpRefunded).expect(200);
      await shop.query(`update orders set payment_status = 'refunded' where id = $1`, [
        gbpRefunded.order.id,
      ]);
      await shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency, status, simulated_outcome, completed_at, provider_reference, decided_at)
         values ($1, $2, $3, 'GBP', 'refunded', 'success', now(), 'ref-1', now())`,
        [gbpRefunded.order.id, customer.id, gbpRefunded.order.totalMinor],
      );
      const gbpOpen = await shop.placeOrder(customer, cartFor(product.id, 1));
      await shop.payWithToken(gbpOpen).expect(200);
      await shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency) values ($1, $2, $3, 'GBP')`,
        [gbpOpen.order.id, customer.id, gbpOpen.order.totalMinor],
      );

      await call('patch', '/api/account').send({ orderCurrency: 'EUR' }).expect(200);
      const eurPaid = await shop.placeOrder(
        { ...customer, orderCurrency: 'EUR' },
        cartFor(product.id, 3),
      );
      await shop.payWithToken(eurPaid).expect(200);
      const waiting = await shop.placeOrder(
        { ...customer, orderCurrency: 'EUR' },
        cartFor(product.id, 1),
      );

      const overview = accountOverviewSchema.parse(
        (await call('get', '/api/account/overview').expect(200)).body,
      );
      expect(overview.paidOrdersCount).toBe(4);
      const gbpSpent = gbpPaid.order.totalMinor + gbpOpen.order.totalMinor;
      expect(overview.spent).toHaveLength(2);
      expect(overview.spent).toEqual(
        expect.arrayContaining([
          { currency: 'GBP', amountMinor: gbpSpent },
          { currency: 'EUR', amountMinor: eurPaid.order.totalMinor },
        ]),
      );
      expect(overview.openRefundsCount).toBe(1);
      expect(overview.pendingOrders).toEqual([
        {
          id: waiting.order.id,
          number: orderReference(waiting.order.id),
          currency: 'EUR',
          totalMinor: waiting.order.totalMinor,
          expiresAt: waiting.order.expiresAt,
        },
      ]);
      expect(overview.latestOrders).toHaveLength(5);
      expect(overview.latestOrders[0]?.id).toBe(waiting.order.id);
      expect(new Date(overview.serverTime).getTime()).toBeGreaterThan(Date.now() - 60_000);
    });

    it('lists only the own data and hides an order that is already overdue', async () => {
      const customer = await shop.newCustomer();
      const stranger = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 10 });
      const strangerOrder = await shop.placeOrder(stranger, cartFor(product.id));
      await shop.payWithToken(strangerOrder).expect(200);
      const overdue = await shop.placeOrder(customer, cartFor(product.id));
      await shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
        overdue.order.id,
      ]);
      const { call } = await signedIn(customer);
      const overview = accountOverviewSchema.parse(
        (await call('get', '/api/account/overview').expect(200)).body,
      );
      expect(overview.paidOrdersCount).toBe(0);
      expect(overview.pendingOrders).toEqual([]);
      expect(overview.latestOrders.map((order) => order.id)).toEqual([overdue.order.id]);

      await shop
        .http()
        .get('/api/account/overview')
        .set('X-Forwarded-For', shop.freshIp())
        .expect(401);
      await shop
        .http()
        .get('/api/account/overview')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(403);
    });
  });
});
