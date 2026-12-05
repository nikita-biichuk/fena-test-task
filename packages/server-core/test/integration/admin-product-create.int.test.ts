import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  adminOrderDetailSchema,
  adminProductListResponseSchema,
  adminProductResponseSchema,
  PRODUCT_ICON_KEYS,
  problemDetailsSchema,
  productListResponseSchema,
  quoteSchema,
  type ProblemDetails,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedProducts } from '../../src/modules/catalog';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { AuditService } from '../../src/modules/audit';
import { createDatabase } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

const SEED_NAME = 'Oak Coffee Table';

describe('admin product create and icons (AC-10, AC-11 of spec 8)', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let audit: AuditService;
  let adminCookie: string;
  let adminId: string;

  const call = (verb: 'get' | 'post' | 'patch', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const problem = (response: { body: unknown }): ProblemDetails =>
    problemDetailsSchema.parse(response.body);
  const unique = (prefix: string) => `${prefix} ${randomUUID().slice(0, 8)}`;
  const body = (overrides: object = {}) => ({
    name: unique('Created'),
    shortDescription: 'A product an admin created.',
    category: 'furniture',
    icon: 'armchair',
    priceList: { gbpMinor: 4500, eurMinor: 5200 },
    inStock: 12,
    allowSellingWhenOutOfStock: false,
    ...overrides,
  });
  const create = (overrides: object = {}) =>
    call('post', '/api/admin/products').send(body(overrides));
  const count = async (name: string) =>
    shop.count('select count(*) n from products where lower(name) = lower($1)', [name]);

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    audit = api.get(AuditService);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('create (AC-10)', () => {
    it('creates a product with every field, answers 201, and audits the after values', async () => {
      const input = body();
      const response = await call('post', '/api/admin/products').send(input).expect(201);
      const { product } = adminProductResponseSchema.parse(response.body);
      expect(product).toMatchObject({
        name: input.name,
        shortDescription: input.shortDescription,
        category: 'furniture',
        icon: 'armchair',
        priceList: { gbpMinor: 4500, eurMinor: 5200 },
        inStock: 12,
        allowSellingWhenOutOfStock: false,
        heldByPendingOrders: 0,
      });
      const rows = (await audit.listForTarget({ type: 'product', id: product.id })).filter(
        (row) => row.actor.type === 'admin',
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'product.created',
        category: 'product',
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            name: { from: null, to: input.name },
            category: { from: null, to: 'furniture' },
            icon: { from: null, to: 'armchair' },
            priceGbpMinor: { from: null, to: 4500 },
            priceEurMinor: { from: null, to: 5200 },
            inStock: { from: null, to: 12 },
            allowSellingWhenOutOfStock: { from: null, to: false },
          },
        },
      });
    });

    it('takes one price, and defaults the category, the icon and selling out of stock', async () => {
      const input = {
        name: unique('Minimal'),
        shortDescription: 'Only GBP.',
        priceList: { gbpMinor: 100 },
        inStock: 0,
      };
      const { product } = adminProductResponseSchema.parse(
        (await call('post', '/api/admin/products').send(input).expect(201)).body,
      );
      expect(product).toMatchObject({
        category: null,
        icon: null,
        priceList: { gbpMinor: 100 },
        allowSellingWhenOutOfStock: false,
      });
      expect(product.priceList.eurMinor).toBeUndefined();
    });

    it('shows the new product in the shop and in the admin list, with its icon', async () => {
      const input = body({ name: unique('Visible'), icon: 'lamp' });
      await call('post', '/api/admin/products').send(input).expect(201);
      const shopList = productListResponseSchema.parse(
        (await shop.http().get('/api/products').set('X-Forwarded-For', shop.freshIp()).expect(200))
          .body,
      );
      expect(shopList.products.find((p) => p.name === input.name)).toMatchObject({ icon: 'lamp' });
      const adminList = adminProductListResponseSchema.parse(
        (await call('get', '/api/admin/products').query({ search: input.name }).expect(200)).body,
      );
      expect(adminList.items[0]).toMatchObject({ name: input.name, icon: 'lamp' });
    });

    it('answers 409 PRODUCT_NAME_TAKEN for a name that exists in any letter case, and stores nothing', async () => {
      const input = body();
      await call('post', '/api/admin/products').send(input).expect(201);
      for (const name of [input.name, input.name.toUpperCase(), input.name.toLowerCase()]) {
        const taken = await call('post', '/api/admin/products').send(body({ name })).expect(409);
        expect(problem(taken).code).toBe('PRODUCT_NAME_TAKEN');
        expect(problem(taken).errors).toEqual([
          { path: 'name', message: 'Another product already has this name.' },
        ]);
      }
      expect(await count(input.name)).toBe(1);
    });

    it('lets two submits race and keeps exactly one', async () => {
      const input = body({ name: unique('Race') });
      const statuses = (
        await Promise.all([
          call('post', '/api/admin/products').send(input),
          call('post', '/api/admin/products').send(input),
        ])
      )
        .map((response) => response.status)
        .sort();
      expect(statuses).toEqual([201, 409]);
      expect(await count(input.name)).toBe(1);
    });

    it('rejects bad input with 400 and an unknown icon key, and stores nothing', async () => {
      const name = unique('Rejected');
      for (const overrides of [
        { priceList: {} },
        { priceList: { gbpMinor: null, eurMinor: null } },
        { priceList: { gbpMinor: -1 } },
        { priceList: { gbpMinor: 1.5 } },
        { priceList: { usdMinor: 5 } },
        { icon: 'not-in-the-list' },
        { category: 'toys' },
        { inStock: -1 },
        { inStock: 10_000_001 },
        { inStock: 1.5 },
        { name: '   ' },
        { shortDescription: '' },
        { allowSellingWhenOutOfStock: 'yes' },
        { id: randomUUID() },
      ]) {
        await create({ name, ...overrides }).expect(400);
      }
      const noPrice = await create({ name, priceList: {} }).expect(400);
      expect(problem(noPrice).errors?.[0]?.path).toBe('priceList');
      expect(await count(name)).toBe(0);
    });

    it('accepts every curated icon key', async () => {
      for (const icon of PRODUCT_ICON_KEYS) await create({ icon }).expect(201);
    });

    it('rolls the create back with its audit row when the audit write fails', async () => {
      const input = body({ name: unique('Rollback') });
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await call('post', '/api/admin/products').send(input).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect(await count(input.name)).toBe(0);
    });

    it('refuses a visitor and a customer', async () => {
      await shop
        .http()
        .post('/api/admin/products')
        .set('X-Forwarded-For', shop.freshIp())
        .send(body())
        .expect(401);
      const customer = await shop.newCustomer();
      const cookie = await shop.sessionCookie('customer', customer.id);
      await shop
        .http()
        .post('/api/admin/products')
        .set('Cookie', cookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send(body())
        .expect(403);
    });
  });

  describe('edit name uniqueness', () => {
    const rename = (id: string, name: string) =>
      call('patch', `/api/admin/products/${id}`).send({ name });
    const created = async (name: string) =>
      adminProductResponseSchema.parse((await create({ name }).expect(201)).body).product;

    it('answers 409 for another product name in a different letter case', async () => {
      const other = await created(unique('Taken'));
      const mine = await created(unique('Mine'));
      const taken = await rename(mine.id, other.name.toUpperCase()).expect(409);
      expect(problem(taken).code).toBe('PRODUCT_NAME_TAKEN');
      expect(problem(taken).errors?.[0]?.path).toBe('name');
    });

    it('lets a product change only the letter case of its own name', async () => {
      const mine = await created(unique('Own Case'));
      const response = await rename(mine.id, mine.name.toLowerCase()).expect(200);
      expect(adminProductResponseSchema.parse(response.body).product.name).toBe(
        mine.name.toLowerCase(),
      );
    });
  });

  describe('seed after a case only rename', () => {
    it('updates the renamed row instead of crashing or adding a duplicate', async () => {
      const db = createDatabase(shop.database.pool);
      await seedProducts(db);
      const [row] = await shop.query('select id from products where name = $1', [SEED_NAME]);
      await call('patch', `/api/admin/products/${row.id}`)
        .send({ name: SEED_NAME.toLowerCase(), icon: 'sofa' })
        .expect(200);
      await seedProducts(db);
      const rows = await shop.query(
        `select id, name, icon from products where lower(name) = lower($1)`,
        [SEED_NAME],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: row.id,
        name: SEED_NAME.toLowerCase(),
        icon: 'armchair',
      });
    });
  });

  describe('icons (AC-11)', () => {
    it('changes and clears the icon on an edit, audited with before and after', async () => {
      const { product } = adminProductResponseSchema.parse((await create().expect(201)).body);
      await call('patch', `/api/admin/products/${product.id}`).send({ icon: 'sofa' }).expect(200);
      await call('patch', `/api/admin/products/${product.id}`).send({ icon: null }).expect(200);
      const changes = (await audit.listForTarget({ type: 'product', id: product.id }))
        .filter((row) => row.action === 'product.updated')
        .map((row) => row.metadata.changes);
      expect(changes).toEqual([
        { icon: { from: 'armchair', to: 'sofa' } },
        { icon: { from: 'sofa', to: null } },
      ]);
      await call('patch', `/api/admin/products/${product.id}`).send({ icon: 'nope' }).expect(400);
    });

    it('reads a stored key that is no longer in the list instead of failing', async () => {
      const retired = await shop.newProduct({ name: unique('Retired'), icon: 'retired-key' });
      const { product } = adminProductResponseSchema.parse(
        (await call('get', `/api/admin/products/${retired.id}`).expect(200)).body,
      );
      expect(product.icon).toBe('retired-key');
      const shopList = productListResponseSchema.parse(
        (await shop.http().get('/api/products').set('X-Forwarded-For', shop.freshIp()).expect(200))
          .body,
      );
      expect(shopList.products.find((p) => p.id === retired.id)?.icon).toBe('retired-key');
    });

    it('snapshots the icon on the order line when the order is placed, whatever the product does later', async () => {
      const product = await shop.newProduct({ name: unique('Snapshot'), icon: 'headphones' });
      const customer = await shop.newCustomer();
      const items = [{ productId: product.id, quantity: 1 }];
      const quote = quoteSchema.parse(
        (
          await shop
            .http()
            .post('/api/orders/quote')
            .set('X-Forwarded-For', shop.freshIp())
            .send({ email: customer.email, items })
            .expect(200)
        ).body,
      );
      expect(quote.lines[0]?.icon).toBe('headphones');
      const placed = await shop.placeOrder(customer, items);
      await call('patch', `/api/admin/products/${product.id}`).send({ icon: 'music' }).expect(200);
      const { order } = adminOrderDetailSchema.parse(
        (await call('get', `/api/admin/orders/${placed.order.id}`).expect(200)).body,
      );
      expect(order.lines[0]?.icon).toBe('headphones');
    });

    it('gives a line of a product with no icon a null icon', async () => {
      const product = await shop.newProduct({ name: unique('Plain') });
      const placed = await shop.placeOrder(await shop.newCustomer(), [
        { productId: product.id, quantity: 1 },
      ]);
      expect(placed.order.lines[0]?.icon).toBeNull();
    });
  });

  describe('name uniqueness migration', () => {
    it('renames names that clash ignoring case, keeping the oldest, before the index is built', async () => {
      const statements = readFileSync(
        resolve(__dirname, '../../drizzle/0010_product_icons.sql'),
        'utf8',
      )
        .split('--> statement-breakpoint')
        .filter((statement) => /\b(UPDATE|CREATE UNIQUE INDEX)\b/.test(statement));
      await shop.query('drop index products_name_lower_unique');
      const insert = (name: string, createdAt: string) =>
        shop.query(
          `insert into products (name, short_description, in_stock, price_gbp_minor, created_at, updated_at)
           values ($1, 'x', 1, 100, $2, $2) returning id`,
          [name, createdAt],
        );
      const base = unique('Clash');
      const [oldest] = await insert(base.toLowerCase(), '2026-01-01');
      const [newer] = await insert(base.toUpperCase(), '2026-01-02');
      const longName = unique('Long').padEnd(120, 'x');
      const [longOldest] = await insert(longName, '2026-01-01');
      const [longNewer] = await insert(longName.toUpperCase(), '2026-01-02');
      for (const statement of statements) await shop.query(statement);
      const read = async (id: string) =>
        (await shop.query('select name, updated_at from products where id = $1', [id]))[0];

      expect((await read(oldest.id)).name).toBe(base.toLowerCase());
      const renamed = await read(newer.id);
      expect(renamed.name).toBe(`${base.toUpperCase()} (${newer.id.slice(0, 8)})`);
      expect(renamed.updated_at.getTime()).toBeGreaterThan(Date.parse('2026-01-02'));
      expect((await read(oldest.id)).updated_at.getTime()).toBe(Date.parse('2026-01-01'));
      const cut = await read(longNewer.id);
      expect(cut.name).toHaveLength(120);
      expect(cut.name).toBe(
        `${longName.toUpperCase().slice(0, 109)} (${longNewer.id.slice(0, 8)})`,
      );
      expect((await read(longOldest.id)).name).toBe(longName);
    });
  });
});
