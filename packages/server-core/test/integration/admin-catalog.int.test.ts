import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  adminCouponDetailSchema,
  adminCouponListResponseSchema,
  adminCouponRedemptionListResponseSchema,
  adminCouponSchema,
  COUPON_DETAIL_CUSTOMER_LIMIT,
  adminCustomerListResponseSchema,
  adminCustomerResponseSchema,
  adminProductListResponseSchema,
  adminProductResponseSchema,
  problemDetailsSchema,
  type ProblemDetails,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { AuditService } from '../../src/modules/audit';
import { CatalogService } from '../../src/modules/catalog';
import { CustomerLifecycleService, CustomersService } from '../../src/modules/customers';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

type Customer = Awaited<ReturnType<ShopHarness['newCustomer']>>;

describe('admin customers, products and coupons', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let audit: AuditService;
  let transactions: TransactionRunner;
  let adminCookie: string;
  let adminId: string;

  const call = (verb: 'get' | 'post' | 'patch', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const problem = (response: { body: unknown }): ProblemDetails =>
    problemDetailsSchema.parse(response.body);
  const changesOf = async (type: 'customer' | 'product' | 'coupon', id: string, action: string) =>
    (await audit.listForTarget({ type, id }))
      .filter((row) => row.action === action)
      .map((row) => row.metadata.changes);
  const audits = async (type: 'customer' | 'product' | 'coupon', id: string) =>
    (await audit.listForTarget({ type, id })).filter((row) => row.actor.type === 'admin');

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    audit = api.get(AuditService);
    transactions = api.get(TransactionRunner);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('customers', () => {
    const customerList = async (query: Record<string, string | number> = {}) =>
      adminCustomerListResponseSchema.parse(
        (await call('get', '/api/admin/customers').query(query).expect(200)).body,
      );
    const patchCustomer = (id: string, body: object) =>
      call('patch', `/api/admin/customers/${id}`).send(body);
    const placePending = async (customer: Customer) => {
      const product = await shop.newProduct({ inStock: 20 });
      return shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
    };

    it('lists customers, searches by name or email, filters, sorts and pages on the server', async () => {
      const unique = randomUUID().slice(0, 8);
      const a = await shop.customers.upsertByEmail({
        name: `Zed ${unique}`,
        email: `zed-${unique}@example.com`,
        deliveryCountry: 'IE',
        orderCurrency: 'EUR',
      });
      const b = await shop.customers.upsertByEmail({
        name: `Amy ${unique}`,
        email: `amy-${unique}@example.com`,
        deliveryCountry: 'GB',
        orderCurrency: 'GBP',
      });
      const bySearch = await customerList({ search: unique, sort: 'name', dir: 'asc' });
      expect(bySearch.items.map((c) => c.id)).toEqual([b.id, a.id]);
      expect((await customerList({ search: `ZED-${unique}` })).items.map((c) => c.id)).toEqual([
        a.id,
      ]);
      expect(
        (await customerList({ search: unique, country: 'IE' })).items.map((c) => c.id),
      ).toEqual([a.id]);
      expect(
        (await customerList({ search: unique, currency: 'GBP' })).items.map((c) => c.id),
      ).toEqual([b.id]);
      expect(
        (await customerList({ search: unique, sort: 'name', dir: 'desc' })).items.map((c) => c.id),
      ).toEqual([a.id, b.id]);
      const firstPage = await customerList({ search: unique, sort: 'name', dir: 'asc', limit: 1 });
      expect(firstPage.items.map((c) => c.id)).toEqual([b.id]);
      const page = await customerList({
        search: unique,
        sort: 'name',
        dir: 'asc',
        limit: 1,
        cursor: firstPage.nextCursor ?? '',
      });
      expect(page.items.map((c) => c.id)).toEqual([a.id]);
      expect(page.nextCursor).toBeNull();
      expect((await customerList({ search: '%' })).items).toEqual([]);
      await call('get', '/api/admin/customers').query({ sort: 'phone' }).expect(400);
    });

    it('shows whether a customer has a pending order', async () => {
      const customer = await shop.newCustomer();
      expect((await customerList({ search: customer.email })).items[0]?.hasPendingOrder).toBe(
        false,
      );
      await placePending(customer);
      expect((await customerList({ search: customer.email })).items[0]).toMatchObject({
        hasPendingOrder: true,
        completedOrdersCount: 0,
      });
    });

    it('edits name, email, delivery country and currency, and audits before and after with the admin as actor', async () => {
      const customer = await shop.newCustomer('GB');
      const email = `Renamed-${randomUUID()}@Example.com`;
      const response = adminCustomerResponseSchema.parse(
        (
          await patchCustomer(customer.id, {
            name: '  Grace Hopper ',
            email,
            deliveryCountry: 'IE',
            orderCurrency: 'EUR',
          }).expect(200)
        ).body,
      );
      expect(response.customer).toMatchObject({
        id: customer.id,
        name: 'Grace Hopper',
        email: email.toLowerCase(),
        deliveryCountry: 'IE',
        orderCurrency: 'EUR',
        hasPendingOrder: false,
      });
      expect(
        (await call('get', `/api/admin/customers/${customer.id}`).expect(200)).body.customer,
      ).toMatchObject({ name: 'Grace Hopper', deliveryCountry: 'IE' });

      const rows = await audits('customer', customer.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'customer.updated',
        category: 'customer',
        actor: { type: 'admin', id: adminId },
        target: { type: 'customer', id: customer.id },
        metadata: {
          changes: {
            name: { from: customer.name, to: 'Grace Hopper' },
            email: { from: customer.email, to: email.toLowerCase() },
            deliveryCountry: { from: 'GB', to: 'IE' },
            orderCurrency: { from: 'GBP', to: 'EUR' },
          },
        },
      });
      // The counters are not something an admin edits, and an edit does not reset them.
      expect(response.customer.completedOrdersCount).toBe(0);
    });

    it('records only the fields that changed, and nothing when nothing did', async () => {
      const customer = await shop.newCustomer();
      await patchCustomer(customer.id, { name: 'Only Name' }).expect(200);
      expect(await changesOf('customer', customer.id, 'customer.updated')).toEqual([
        { name: { from: customer.name, to: 'Only Name' } },
      ]);
      await patchCustomer(customer.id, {
        name: 'Only Name',
        deliveryCountry: customer.deliveryCountry,
      }).expect(200);
      expect(await audits('customer', customer.id)).toHaveLength(1);
    });

    it('refuses a country or currency change while the customer has a pending order (409 with the reason), and changes nothing', async () => {
      const customer = await shop.newCustomer('GB');
      await placePending(customer);

      for (const body of [
        { deliveryCountry: 'IE' },
        { orderCurrency: 'EUR' },
        { deliveryCountry: 'IE', orderCurrency: 'EUR', name: 'Changed' },
      ]) {
        const response = await patchCustomer(customer.id, body).expect(409);
        const details = problem(response);
        expect(details.code).toBe('CUSTOMER_HAS_PENDING_ORDER');
        expect(details.detail).toMatch(/pending order/);
      }
      expect(
        (
          await shop.query(
            `select name, delivery_country, order_currency from customers where id = $1`,
            [customer.id],
          )
        )[0],
      ).toEqual({ name: customer.name, delivery_country: 'GB', order_currency: 'GBP' });
      expect(await audits('customer', customer.id)).toHaveLength(0);

      // Name and email are not part of the lock.
      await patchCustomer(customer.id, { name: 'Still Editable' }).expect(200);
      // Setting the same country is not a change.
      await patchCustomer(customer.id, { deliveryCountry: 'GB', orderCurrency: 'GBP' }).expect(200);
    });

    it('allows the change again once the pending order is paid or expired', async () => {
      const payer = await shop.newCustomer('GB');
      const paid = await placePending(payer);
      await patchCustomer(payer.id, { orderCurrency: 'EUR' }).expect(409);
      await shop.payWithToken(paid).expect(200);
      await patchCustomer(payer.id, { orderCurrency: 'EUR' }).expect(200);

      const waiter = await shop.newCustomer('GB');
      const expiring = await placePending(waiter);
      await patchCustomer(waiter.id, { deliveryCountry: 'IE' }).expect(409);
      await shop.query(`update orders set expires_at = now() - interval '1 second' where id = $1`, [
        expiring.order.id,
      ]);
      await shop.query(`update orders set payment_status = 'expired' where id = $1`, [
        expiring.order.id,
      ]);
      await patchCustomer(waiter.id, { deliveryCountry: 'IE' }).expect(200);
    });

    it('prices the next order with the new country and currency', async () => {
      const customer = await shop.newCustomer('GB');
      await patchCustomer(customer.id, { deliveryCountry: 'IE', orderCurrency: 'EUR' }).expect(200);
      const product = await shop.newProduct({ priceList: { gbpMinor: 10000, eurMinor: 20000 } });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      expect(placed.order).toMatchObject({
        currency: 'EUR',
        country: 'IE',
        vatRatePercent: 23,
        totalMinor: 24600,
      });
    });

    it('rejects an email another customer has, a bad email, bad values and an empty or unknown body', async () => {
      const first = await shop.newCustomer();
      const second = await shop.newCustomer();
      const taken = await patchCustomer(second.id, { email: first.email.toUpperCase() }).expect(
        409,
      );
      expect(problem(taken).code).toBe('CUSTOMER_EMAIL_TAKEN');
      expect(
        (await shop.query(`select email from customers where id = $1`, [second.id]))[0].email,
      ).toBe(second.email);
      for (const body of [
        { email: 'not-an-email' },
        { name: '' },
        { deliveryCountry: 'FR' },
        { orderCurrency: 'USD' },
        {},
        { completedOrdersCount: 5 },
      ]) {
        await patchCustomer(second.id, body).expect(400);
      }
      await patchCustomer(randomUUID(), { name: 'x' }).expect(404);
      await patchCustomer('nope', { name: 'x' }).expect(404);
      await call('get', `/api/admin/customers/${randomUUID()}`).expect(404);
    });

    it('rolls the edit back with its audit row when the audit write fails', async () => {
      const customer = await shop.newCustomer();
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await patchCustomer(customer.id, { name: 'Never Saved' }).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect(
        (await shop.query(`select name from customers where id = $1`, [customer.id]))[0].name,
      ).toBe(customer.name);
    });

    it('holds the customer row lock: an order being placed waits for an edit in progress, and then sees the new region', async () => {
      const customer = await shop.newCustomer('GB');
      const product = await shop.newProduct({ inStock: 20 });
      let release: () => void = () => undefined;
      const hold = new Promise<void>((resolve) => (release = resolve));
      let locked: () => void = () => undefined;
      const lockTaken = new Promise<void>((resolve) => (locked = resolve));
      const customers = api.get(CustomersService);
      const lifecycle = api.get(CustomerLifecycleService);

      const editor = transactions.run(async () => {
        await customers.lockForEdit(customer.id);
        locked();
        await hold;
        await lifecycle.applyEdit(
          customer.id,
          { deliveryCountry: 'IE', orderCurrency: 'EUR' },
          { type: 'admin', id: adminId },
        );
      });
      await lockTaken;

      let settled = false;
      const placing = shop
        .postOrder(customer, [{ productId: product.id, quantity: 1 }])
        .finally(() => (settled = true));
      // The quote does not lock; the order itself has to wait for the edit.
      await new Promise((resolve) => setTimeout(resolve, 600));
      expect(settled).toBe(false);
      release();
      await editor;
      const refused = await placing;
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('CUSTOMER_CHANGED');
      // No pending order was created for a region the customer no longer has.
      expect(
        await shop.count(`select count(*) n from orders where customer_id = $1`, [customer.id]),
      ).toBe(0);
    });

    it('never leaves a pending order for a region the customer no longer has, whatever the interleaving', async () => {
      for (let round = 0; round < 6; round += 1) {
        const customer = await shop.newCustomer('GB');
        const product = await shop.newProduct({ inStock: 50 });
        const [, patch] = await Promise.allSettled([
          shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]),
          patchCustomer(customer.id, { deliveryCountry: 'IE', orderCurrency: 'EUR' }),
        ]);
        expect(patch.status).toBe('fulfilled');
        const now = (
          await shop.query(`select delivery_country, order_currency from customers where id = $1`, [
            customer.id,
          ])
        )[0];
        const open = await shop.query(
          `select currency, delivery_country from orders where customer_id = $1 and payment_status = 'pending'`,
          [customer.id],
        );
        for (const order of open) {
          expect(order).toEqual({
            currency: now.order_currency,
            delivery_country: now.delivery_country,
          });
        }
      }
    });
  });

  describe('products', () => {
    const productList = async (query: Record<string, string | number> = {}) =>
      adminProductListResponseSchema.parse(
        (await call('get', '/api/admin/products').query(query).expect(200)).body,
      );
    const patchProduct = (id: string, body: object) =>
      call('patch', `/api/admin/products/${id}`).send(body);
    const named = (prefix: string, overrides = {}) =>
      shop.newProduct({ name: `${prefix} ${randomUUID().slice(0, 8)}`, ...overrides });

    it('lists products with search, category and stock filters, sorts and pages on the server', async () => {
      const tag = randomUUID().slice(0, 8);
      const chair = await shop.newProduct({
        name: `Chair ${tag}`,
        category: 'furniture',
        inStock: 5,
      });
      const phone = await shop.newProduct({
        name: `Phone ${tag}`,
        category: 'electronics',
        inStock: 0,
      });
      const mug = await shop.newProduct({ name: `Mug ${tag}`, category: null, inStock: 12 });

      const all = await productList({ search: tag, sort: 'name', dir: 'asc' });
      expect(all.items.map((p) => p.id)).toEqual([chair.id, mug.id, phone.id]);
      expect(
        (await productList({ search: tag, category: 'furniture' })).items.map((p) => p.id),
      ).toEqual([chair.id]);
      expect((await productList({ search: tag, category: 'none' })).items.map((p) => p.id)).toEqual(
        [mug.id],
      );
      expect((await productList({ search: tag, stock: 'out' })).items.map((p) => p.id)).toEqual([
        phone.id,
      ]);
      expect(
        (await productList({ search: tag, sort: 'inStock', dir: 'desc' })).items.map((p) => p.id),
      ).toEqual([mug.id, chair.id, phone.id]);
      expect(
        (await productList({ search: tag, sort: 'category', dir: 'asc' })).items.map((p) => p.id),
      ).toEqual([phone.id, chair.id, mug.id]);
      const firstTwo = await productList({ search: tag, sort: 'name', dir: 'asc', limit: 2 });
      expect(
        (
          await productList({
            search: tag,
            sort: 'name',
            dir: 'asc',
            limit: 2,
            cursor: firstTwo.nextCursor ?? '',
          })
        ).items.map((p) => p.id),
      ).toEqual([phone.id]);
      await call('get', '/api/admin/products').query({ category: 'toys' }).expect(400);
      await call('get', '/api/admin/products').query({ sort: 'price' }).expect(400);
    });

    it('shows how many units pending orders hold, for information only', async () => {
      const product = await named('Held', { inStock: 10 });
      const customer = await shop.newCustomer();
      const first = await shop.placeOrder(customer, [{ productId: product.id, quantity: 3 }]);
      await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
      const row = (await productList({ search: product.name })).items[0];
      // Stock already has the 5 held units taken out.
      expect(row).toMatchObject({ id: product.id, inStock: 5, heldByPendingOrders: 5 });
      await shop.payWithToken(first).expect(200);
      expect((await productList({ search: product.name })).items[0]).toMatchObject({
        inStock: 5,
        heldByPendingOrders: 2,
      });
      expect(
        (await call('get', `/api/admin/products/${product.id}`).expect(200)).body.product
          .heldByPendingOrders,
      ).toBe(2);
    });

    it('edits name, description, category, prices, stock and allowSellingWhenOutOfStock, and audits before and after', async () => {
      const product = await named('Edit me', {
        inStock: 4,
        category: 'furniture',
        priceList: { gbpMinor: 1000, eurMinor: 1200 },
      });
      const name = `Renamed ${randomUUID().slice(0, 8)}`;
      const response = adminProductResponseSchema.parse(
        (
          await patchProduct(product.id, {
            name,
            shortDescription: 'A better description.',
            category: 'electronics',
            priceList: { gbpMinor: 2500, eurMinor: 3000 },
            inStock: 40,
            allowSellingWhenOutOfStock: true,
          }).expect(200)
        ).body,
      );
      expect(response.product).toMatchObject({
        id: product.id,
        name,
        shortDescription: 'A better description.',
        category: 'electronics',
        priceList: { gbpMinor: 2500, eurMinor: 3000 },
        inStock: 40,
        allowSellingWhenOutOfStock: true,
      });
      const rows = await audits('product', product.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'product.updated',
        category: 'product',
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            name: { from: product.name, to: name },
            shortDescription: { from: product.shortDescription, to: 'A better description.' },
            category: { from: 'furniture', to: 'electronics' },
            priceGbpMinor: { from: 1000, to: 2500 },
            priceEurMinor: { from: 1200, to: 3000 },
            inStock: { from: 4, to: 40 },
            allowSellingWhenOutOfStock: { from: false, to: true },
          },
        },
      });
    });

    it('sets stock as an absolute number, whatever pending orders hold, and records only what changed', async () => {
      const product = await named('Absolute', { inStock: 10 });
      const customer = await shop.newCustomer();
      await shop.placeOrder(customer, [{ productId: product.id, quantity: 4 }]); // stock is 6, 4 held
      const set = adminProductResponseSchema.parse(
        (await patchProduct(product.id, { inStock: 25 }).expect(200)).body,
      );
      expect(set.product).toMatchObject({ inStock: 25, heldByPendingOrders: 4 });
      expect(await shop.stockOf(product.id)).toBe(25);
      expect(await changesOf('product', product.id, 'product.updated')).toEqual([
        { inStock: { from: 6, to: 25 } },
      ]);
      // Setting the stock it already has changes and audits nothing.
      await patchProduct(product.id, { inStock: 25 }).expect(200);
      expect(await audits('product', product.id)).toHaveLength(1);
      await patchProduct(product.id, { inStock: 0 }).expect(200);
      expect(await shop.stockOf(product.id)).toBe(0);
    });

    it('takes the same row lock orders use: the edit waits for an order in progress, and an order waits for the edit', async () => {
      const product = await named('Locked', { inStock: 10 });
      const catalog = api.get(CatalogService);
      let release: () => void = () => undefined;
      const hold = new Promise<void>((resolve) => (release = resolve));
      let locked: () => void = () => undefined;
      const lockTaken = new Promise<void>((resolve) => (locked = resolve));

      // An order is being placed: it holds the product row (`lockForOrder`) until it commits.
      const ordering = transactions.run(async () => {
        await catalog.lockForOrder([product.id]);
        locked();
        await hold;
        await catalog.reserveStock(product.id, 3);
      });
      await lockTaken;

      let settled = false;
      const editing = patchProduct(product.id, { inStock: 100 }).then((response) => {
        settled = true;
        return response;
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(settled).toBe(false);
      expect(await shop.stockOf(product.id)).toBe(10);
      release();
      await ordering;
      const response = await editing;
      expect(response.status).toBe(200);
      // The edit came second, so its absolute number is the one that stands.
      expect(await shop.stockOf(product.id)).toBe(100);
    });

    it('keeps the stock consistent when orders are placed while the stock is edited', async () => {
      const product = await named('Busy', { inStock: 10 });
      const customers = await Promise.all([1, 2, 3, 4, 5].map(() => shop.newCustomer()));
      const results = await Promise.allSettled([
        ...customers.map((customer) =>
          shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]),
        ),
        patchProduct(product.id, { inStock: 100 }),
      ]);
      expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
      const orders = await shop.count(`select count(*) n from order_lines where product_id = $1`, [
        product.id,
      ]);
      expect(orders).toBe(5);
      // Orders that reserved before the edit were overwritten by the absolute number, the ones after
      // took one unit each from it: never above 100, never below 95, never a lost update.
      const stock = await shop.stockOf(product.id);
      expect(stock).toBeGreaterThanOrEqual(95);
      expect(stock).toBeLessThanOrEqual(100);
    });

    it('removing a price stops the product being sold in that currency, and allowSellingWhenOutOfStock changes what can be ordered', async () => {
      const product = await named('Sale rules', {
        inStock: 0,
        priceList: { gbpMinor: 5000, eurMinor: 6000 },
      });
      const customer = await shop.newCustomer('GB');
      const order = () =>
        shop
          .http()
          .post('/api/orders/quote')
          .set('X-Forwarded-For', shop.freshIp())
          .send({ email: customer.email, items: [{ productId: product.id, quantity: 1 }] });
      await order().expect(409); // out of stock
      await patchProduct(product.id, { allowSellingWhenOutOfStock: true }).expect(200);
      await order().expect(200);
      await patchProduct(product.id, { priceList: { gbpMinor: null } }).expect(200);
      const refused = await order().expect(422);
      expect(problem(refused).code).toBe('PRICE_UNAVAILABLE');
      expect(
        (await call('get', `/api/admin/products/${product.id}`).expect(200)).body.product.priceList,
      ).toEqual({ eurMinor: 6000 });
    });

    it('rejects bad values, a product with no price at all, a name another product has, an empty or unknown body', async () => {
      const product = await named('Rules', { priceList: { gbpMinor: 1000 } });
      const other = await named('Other');
      for (const body of [
        { inStock: -1 },
        { inStock: 1.5 },
        { inStock: 10_000_001 },
        { priceList: { gbpMinor: -5 } },
        { priceList: { eurMinor: 1.5 } },
        { category: 'toys' },
        { name: '' },
        { allowSellingWhenOutOfStock: 'yes' },
        {},
        { id: randomUUID() },
        { priceList: { usdMinor: 5 } },
      ]) {
        await patchProduct(product.id, body).expect(400);
      }
      const noPrice = await patchProduct(product.id, { priceList: { gbpMinor: null } }).expect(400);
      expect(problem(noPrice).errors?.[0]?.path).toBe('priceList');
      const taken = await patchProduct(product.id, { name: other.name }).expect(409);
      expect(problem(taken).code).toBe('PRODUCT_NAME_TAKEN');
      await patchProduct(randomUUID(), { inStock: 1 }).expect(404);
      await patchProduct('nope', { inStock: 1 }).expect(404);
      expect(await audits('product', product.id)).toHaveLength(0);
    });

    it('rolls the edit back with its audit row when the audit write fails', async () => {
      const product = await named('Rollback', { inStock: 7 });
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await patchProduct(product.id, { inStock: 99 }).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect(await shop.stockOf(product.id)).toBe(7);
    });
  });

  describe('coupons', () => {
    const couponList = async (query: Record<string, string | number> = {}) =>
      adminCouponListResponseSchema.parse(
        (await call('get', '/api/admin/coupons').query(query).expect(200)).body,
      );
    const createCoupon = (body: object) => call('post', '/api/admin/coupons').send(body);
    const detail = async (id: string) =>
      adminCouponDetailSchema.parse(
        (await call('get', `/api/admin/coupons/${id}`).expect(200)).body,
      );
    const code = () => `ADM${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
    const quote = (customer: Customer, productId: string, couponCode: string) =>
      shop
        .http()
        .post('/api/orders/quote')
        .set('X-Forwarded-For', shop.freshIp())
        .send({ email: customer.email, items: [{ productId, quantity: 1 }], couponCode });

    it('creates a coupon, keeps its code upper case and audits it', async () => {
      const lowered = code().toLowerCase();
      const created = adminCouponSchema.parse(
        (
          await createCoupon({
            code: ` ${lowered} `,
            discountPercentage: 15,
            category: 'furniture',
            expiresAt: '2099-01-01T00:00:00.000Z',
            maxRedemptions: 3,
          }).expect(201)
        ).body,
      );
      expect(created).toMatchObject({
        code: lowered.toUpperCase(),
        discountPercentage: 15,
        category: 'furniture',
        expiresAt: '2099-01-01T00:00:00.000Z',
        expired: false,
        maxRedemptions: 3,
        assignedCount: 0,
        redemptions: { reserved: 0, consumed: 0, released: 0 },
      });
      const rows = await audits('coupon', created.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'coupon.created',
        category: 'coupon',
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            code: { from: null, to: lowered.toUpperCase() },
            discountPercentage: { from: null, to: 15 },
            category: { from: null, to: 'furniture' },
            maxRedemptions: { from: null, to: 3 },
          },
        },
      });
      expect((await couponList({ search: lowered })).items.map((c) => c.id)).toEqual([created.id]);
    });

    it('creates an open ended coupon with defaults', async () => {
      const created = adminCouponSchema.parse(
        (await createCoupon({ code: code(), discountPercentage: 10 }).expect(201)).body,
      );
      expect(created).toMatchObject({
        category: null,
        expiresAt: null,
        maxRedemptions: null,
        expired: false,
      });
    });

    it('rejects a code that exists, and bad codes, percentages, categories, limits and dates', async () => {
      const taken = code();
      await createCoupon({ code: taken, discountPercentage: 10 }).expect(201);
      const duplicate = await createCoupon({
        code: taken.toLowerCase(),
        discountPercentage: 20,
      }).expect(409);
      expect(problem(duplicate).code).toBe('COUPON_CODE_TAKEN');
      expect(await shop.count(`select count(*) n from coupons where code = $1`, [taken])).toBe(1);
      for (const body of [
        { code: 'AB', discountPercentage: 10 },
        { code: 'has space', discountPercentage: 10 },
        { code: code(), discountPercentage: 0 },
        { code: code(), discountPercentage: 101 },
        { code: code(), discountPercentage: 10.5 },
        { code: code(), discountPercentage: 10, category: 'toys' },
        { code: code(), discountPercentage: 10, maxRedemptions: 0 },
        { code: code(), discountPercentage: 10, expiresAt: 'tomorrow' },
        { code: code(), discountPercentage: 10, expiresAt: '2020-01-01T00:00:00.000Z' },
        { code: code(), discountPercentage: 10, status: 'active' },
        {},
      ]) {
        await createCoupon(body).expect(400);
      }
    });

    it('expires a coupon now: the next order check refuses it, and the change is audited with before and after', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct();
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer] });
      const id = (await shop.query(`select id from coupons where code = $1`, [couponCode]))[0].id;
      await quote(customer, product.id, couponCode).expect(200);

      const expired = adminCouponSchema.parse(
        (await call('post', `/api/admin/coupons/${id}/expire`).send({}).expect(200)).body,
      );
      expect(expired.expired).toBe(true);
      expect(expired.expiresAt).not.toBeNull();
      const refused = await quote(customer, product.id, couponCode).expect(422);
      expect(problem(refused).code).toBe('COUPON_EXPIRED');

      const [change] = await changesOf('coupon', id, 'coupon.expired');
      expect(change).toEqual({ expiresAt: { from: null, to: expired.expiresAt } });
      expect((await audits('coupon', id))[0]).toMatchObject({
        actor: { type: 'admin', id: adminId },
      });
    });

    it('answers 409 when the coupon is already expired, and 404 for an unknown one', async () => {
      const id = (
        await shop.query(
          `insert into coupons (code, discount_percentage, expires_at) values ($1, 10, now() - interval '1 day') returning id`,
          [code()],
        )
      )[0].id;
      const conflict = await call('post', `/api/admin/coupons/${id}/expire`).send({}).expect(409);
      expect(problem(conflict).code).toBe('COUPON_ALREADY_EXPIRED');
      expect(await audits('coupon', id)).toHaveLength(0);
      await call('post', `/api/admin/coupons/${randomUUID()}/expire`).send({}).expect(404);
      await call('post', '/api/admin/coupons/nope/expire').send({}).expect(404);
      await call('get', `/api/admin/coupons/${randomUUID()}`).expect(404);
    });

    it('lets an order that already holds the coupon keep it after the coupon is expired', async () => {
      const customer = await shop.newCustomer();
      const product = await shop.newProduct();
      const couponCode = await shop.newCoupon({ percent: 10, for: [customer] });
      const placed = await shop.placeOrder(
        customer,
        [{ productId: product.id, quantity: 1 }],
        couponCode,
      );
      const id = (await shop.query(`select id from coupons where code = $1`, [couponCode]))[0].id;
      await call('post', `/api/admin/coupons/${id}/expire`).send({}).expect(200);
      await shop.payWithToken(placed).expect(200);
      expect((await detail(id)).coupon.redemptions).toEqual({
        reserved: 0,
        consumed: 1,
        released: 0,
      });
    });

    it('assigns a coupon to customers by email, and only they can use it', async () => {
      const holder = await shop.newCustomer();
      const stranger = await shop.newCustomer();
      const product = await shop.newProduct();
      const created = adminCouponSchema.parse(
        (await createCoupon({ code: code(), discountPercentage: 20 }).expect(201)).body,
      );
      await quote(holder, product.id, created.code).expect(422); // not assigned yet

      const assigned = adminCouponDetailSchema.parse(
        (
          await call('post', `/api/admin/coupons/${created.id}/assign`)
            .send({ emails: [holder.email.toUpperCase(), holder.email] })
            .expect(200)
        ).body,
      );
      expect(assigned.customers.map((customer) => customer.email)).toEqual([holder.email]);
      expect(assigned.coupon.assignedCount).toBe(1);
      await quote(holder, product.id, created.code).expect(200);
      const refused = await quote(stranger, product.id, created.code).expect(422);
      // The quote names the customer by email only (a guest), who cannot tell "not assigned" from "unknown".
      expect(problem(refused).code).toBe('COUPON_UNKNOWN');

      const rows = await audits('coupon', created.id);
      expect(rows.map((row) => row.action)).toEqual(['coupon.created', 'coupon.assigned']);
      expect(rows[1]).toMatchObject({
        actor: { type: 'admin', id: adminId },
        metadata: { changes: { assignedCount: { from: 0, to: 1 } }, customerIds: [holder.id] },
      });
    });

    it('skips customers who hold the coupon already, writes no audit row for nothing new, and refuses an unknown email without assigning anyone', async () => {
      const first = await shop.newCustomer();
      const second = await shop.newCustomer();
      const created = adminCouponSchema.parse(
        (await createCoupon({ code: code(), discountPercentage: 5 }).expect(201)).body,
      );
      const assign = (emails: string[]) =>
        call('post', `/api/admin/coupons/${created.id}/assign`).send({ emails });
      await assign([first.email]).expect(200);
      const again = adminCouponDetailSchema.parse(
        (await assign([first.email, second.email]).expect(200)).body,
      );
      expect(again.customers.map((c) => c.email).sort()).toEqual(
        [first.email, second.email].sort(),
      );
      const auditBefore = (await audits('coupon', created.id)).length;
      await assign([first.email]).expect(200);
      expect((await audits('coupon', created.id)).length).toBe(auditBefore);

      const unknown = `nobody-${randomUUID()}@example.com`;
      const third = await shop.newCustomer();
      const response = await assign([third.email, unknown]).expect(400);
      expect(problem(response).errors?.[0]).toMatchObject({
        path: 'emails',
        message: expect.stringContaining(unknown),
      });
      expect((await detail(created.id)).customers.map((c) => c.id)).not.toContain(third.id);
      await assign([]).expect(400);
      await assign(['not-an-email']).expect(400);
      await call('post', `/api/admin/coupons/${randomUUID()}/assign`)
        .send({ emails: [first.email] })
        .expect(404);
    });

    it('lists at most COUPON_DETAIL_CUSTOMER_LIMIT holders, newest assignment first, and still counts them all', async () => {
      const created = adminCouponSchema.parse(
        (await createCoupon({ code: code(), discountPercentage: 5 }).expect(201)).body,
      );
      const total = COUPON_DETAIL_CUSTOMER_LIMIT + 5;
      const tag = randomUUID().slice(0, 8);
      await shop.query(
        `insert into customers (name, email, delivery_country, order_currency)
         select 'Holder ' || n, 'holder-' || n || '-' || $1 || '@example.com', 'GB', 'GBP'
         from generate_series(1, $2::int) n`,
        [tag, total],
      );
      await shop.query(
        `insert into customer_coupons (coupon_id, customer_id, created_at)
         select $1, c.id, now() - (right(c.name, length(c.name) - 7)::int * interval '1 minute')
         from customers c where c.email like $2`,
        [created.id, `holder-%-${tag}@example.com`],
      );

      const view = await detail(created.id);
      expect(view.coupon.assignedCount).toBe(total);
      expect(view.customers).toHaveLength(COUPON_DETAIL_CUSTOMER_LIMIT);
      // Holder 1 was assigned last (the smallest offset), holder 105 first and so it is cut off.
      expect(view.customers[0]?.name).toBe('Holder 1');
      expect(view.customers.map((c) => c.name)).not.toContain(`Holder ${total}`);
      const times = view.customers.map((c) => Date.parse(c.assignedAt));
      expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it('shows the usage: who redeemed the coupon with which order, and where each redemption stands', async () => {
      const buyer = await shop.newCustomer();
      const other = await shop.newCustomer();
      const product = await shop.newProduct({ inStock: 20 });
      const couponCode = await shop.newCoupon({ percent: 10, for: [buyer, other], max: 5 });
      const id = (await shop.query(`select id from coupons where code = $1`, [couponCode]))[0].id;

      const paid = await shop.placeOrder(
        buyer,
        [{ productId: product.id, quantity: 1 }],
        couponCode,
      );
      await shop.payWithToken(paid).expect(200);
      const pending = await shop.placeOrder(
        other,
        [{ productId: product.id, quantity: 1 }],
        couponCode,
      );
      const expiring = await shop.placeOrder(
        buyer,
        [{ productId: product.id, quantity: 1 }],
        couponCode,
      );
      await shop.query(`update coupon_redemptions set status = 'released' where order_id = $1`, [
        expiring.order.id,
      ]);

      const usage = await detail(id);
      expect(usage.coupon.redemptions).toEqual({ reserved: 1, consumed: 1, released: 1 });
      expect(usage.coupon.assignedCount).toBe(2);
      expect(usage.customers.map((c) => c.email).sort()).toEqual([buyer.email, other.email].sort());
      const redemptions = adminCouponRedemptionListResponseSchema.parse(
        (await call('get', `/api/admin/coupons/${id}/redemptions`).expect(200)).body,
      );
      expect(redemptions.nextCursor).toBeNull();
      const byOrder = new Map(redemptions.items.map((r) => [r.orderId, r]));
      expect(byOrder.get(paid.order.id)).toMatchObject({
        status: 'consumed',
        customer: { id: buyer.id, email: buyer.email },
      });
      expect(byOrder.get(pending.order.id)).toMatchObject({
        status: 'reserved',
        customer: { id: other.id },
      });
      expect(byOrder.get(expiring.order.id)).toMatchObject({ status: 'released' });
      // Newest first.
      const times = redemptions.items.map((r) => Date.parse(r.createdAt));
      expect(times).toEqual([...times].sort((a, b) => b - a));
    });

    it('lists coupons with their counts, filters by status, searches, sorts and pages on the server', async () => {
      const tag = randomUUID().replaceAll('-', '').slice(0, 6).toUpperCase();
      const make = async (suffix: string, percent: number, expired: boolean) =>
        (
          await shop.query(
            `insert into coupons (code, discount_percentage, expires_at) values ($1, $2, $3) returning id`,
            [`LST${tag}${suffix}`, percent, expired ? new Date(Date.now() - 86_400_000) : null],
          )
        )[0].id as string;
      const a = await make('A', 30, false);
      const b = await make('B', 10, true);
      const c = await make('C', 20, false);

      const ids = (page: { items: { id: string }[] }) => page.items.map((coupon) => coupon.id);
      expect(ids(await couponList({ search: `LST${tag}`, sort: 'code', dir: 'asc' }))).toEqual([
        a,
        b,
        c,
      ]);
      expect(
        ids(await couponList({ search: `lst${tag}`, status: 'active', sort: 'code', dir: 'asc' })),
      ).toEqual([a, c]);
      expect(ids(await couponList({ search: `LST${tag}`, status: 'expired' }))).toEqual([b]);
      expect(
        ids(await couponList({ search: `LST${tag}`, sort: 'discountPercentage', dir: 'desc' })),
      ).toEqual([a, c, b]);
      const firstTwo = await couponList({
        search: `LST${tag}`,
        sort: 'code',
        dir: 'asc',
        limit: 2,
      });
      const page = await couponList({
        search: `LST${tag}`,
        sort: 'code',
        dir: 'asc',
        limit: 2,
        cursor: firstTwo.nextCursor ?? '',
      });
      expect(ids(page)).toEqual([c]);
      expect(page.nextCursor).toBeNull();
      expect(
        (await couponList({ search: `LST${tag}` })).items.find((coupon) => coupon.id === b)
          ?.expired,
      ).toBe(true);
      await call('get', '/api/admin/coupons').query({ status: 'soon' }).expect(400);
    });

    it('rolls a create back with its audit row when the audit write fails', async () => {
      const lost = code();
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await createCoupon({ code: lost, discountPercentage: 10 }).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect(await shop.count(`select count(*) n from coupons where code = $1`, [lost])).toBe(0);
    });
  });
});
