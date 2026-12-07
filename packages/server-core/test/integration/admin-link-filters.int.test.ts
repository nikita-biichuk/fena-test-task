import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  LAST_PAGE_CURSOR,
  adminCustomerListResponseSchema,
  adminEmailListResponseSchema,
  adminProductListResponseSchema,
  adminOrderListResponseSchema,
  adminRefundListResponseSchema,
  adminTransactionListResponseSchema,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

type Params = Record<string, string | number>;
type Page = { items: { id: string }[]; nextCursor: string | null; prevCursor: string | null };

describe('admin list filters for the cross links', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;

  const get = (path: string, query: Params = {}) =>
    shop.asAdmin(adminCookie)('get', path).query(query);
  const orders = async (query: Params = {}) =>
    adminOrderListResponseSchema.parse((await get('/api/admin/orders', query).expect(200)).body);
  const transactions = async (query: Params = {}) =>
    adminTransactionListResponseSchema.parse(
      (await get('/api/admin/transactions', query).expect(200)).body,
    );
  const refunds = async (query: Params = {}) =>
    adminRefundListResponseSchema.parse((await get('/api/admin/refunds', query).expect(200)).body);
  const customers = async (query: Params = {}) =>
    adminCustomerListResponseSchema.parse(
      (await get('/api/admin/customers', query).expect(200)).body,
    );

  const products = async (query: Params = {}) =>
    adminProductListResponseSchema.parse(
      (await get('/api/admin/products', query).expect(200)).body,
    );
  const failedEmails = async (query: Params = {}) =>
    adminEmailListResponseSchema.parse((await get('/api/admin/emails', query).expect(200)).body);

  const ids = (page: Page) => page.items.map((item) => item.id);

  /** Follows `nextCursor` one row at a time and answers every ID seen, in order. */
  const walk = async (list: (query: Params) => Promise<Page>, query: Params) => {
    const seen: string[] = [];
    let page = await list({ ...query, limit: 1 });
    for (let guard = 0; guard < 50; guard += 1) {
      seen.push(...ids(page));
      if (!page.nextCursor) break;
      page = await list({ ...query, limit: 1, cursor: page.nextCursor });
    }
    return seen;
  };

  const refused = async (path: string, query: Params) => {
    const response = await get(path, query).expect(400);
    return problemDetailsSchema.parse(response.body).code;
  };

  const placeFor = async (
    customer: Awaited<ReturnType<ShopHarness['newCustomer']>>,
    productIds: string[],
    coupon?: string,
  ) => {
    const placed = await shop.placeOrder(
      customer,
      productIds.map((productId) => ({ productId, quantity: 1 })),
      coupon,
    );
    // Distinct creation times, so a one row walk has a defined order.
    await shop.query(
      `update orders set created_at = now() - make_interval(secs => $2::int) where id = $1`,
      [placed.order.id, (await shop.count('select count(*) n from orders')) * 10],
    );
    return placed;
  };

  let ada: Awaited<ReturnType<ShopHarness['newCustomer']>>;
  let bob: Awaited<ReturnType<ShopHarness['newCustomer']>>;
  let couponId: string;
  let p1: { id: string };
  let p2: { id: string };
  // ada: o1 (p1, coupon, paid after a failed attempt), o2 (p2), o3 (p1 and p2, coupon, expired)
  // bob: o4 (p2, paid)
  const placed: Record<'o1' | 'o2' | 'o3' | 'o4', string> = { o1: '', o2: '', o3: '', o4: '' };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ cookie: adminCookie } = await shop.adminSession());

    ada = await shop.newCustomer('GB');
    bob = await shop.newCustomer('GB');
    p1 = await shop.newProduct();
    p2 = await shop.newProduct();
    const code = await shop.newCoupon({ for: [ada] });
    couponId = (await shop.query('select id from coupons where code = $1', [code]))[0].id;

    const o1 = await placeFor(ada, [p1.id], code);
    const o2 = await placeFor(ada, [p2.id]);
    const o3 = await placeFor(ada, [p1.id, p2.id], code);
    const o4 = await placeFor(bob, [p2.id]);
    Object.assign(placed, { o1: o1.order.id, o2: o2.order.id, o3: o3.order.id, o4: o4.order.id });

    await shop.payWithToken(o1, 'failure').expect(200);
    await shop.payWithToken(o1).expect(200);
    await shop.payWithToken(o2, 'failure').expect(200);
    await shop.payWithToken(o4).expect(200);
    await shop.query(`update orders set payment_status = 'expired' where id = $1`, [o3.order.id]);
    await shop.query(`update coupon_redemptions set status = 'released' where order_id = $1`, [
      o3.order.id,
    ]);

    const refund = (orderId: string, customerId: string, status: 'rejected' | 'requested') =>
      shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency, status, rejection_reason, decided_at)
         values ($1, $2, 100, 'GBP', $3, case when $3 = 'rejected' then 'No' end,
                 case when $3 = 'rejected' then now() end)`,
        [orderId, customerId, status],
      );
    await refund(o1.order.id, ada.id, 'rejected');
    await refund(o1.order.id, ada.id, 'requested');
    await refund(o4.order.id, bob.id, 'requested');
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('orders', () => {
    const sorted = (...keys: ('o1' | 'o2' | 'o3' | 'o4')[]) =>
      keys.map((key) => placed[key]).sort();

    it('filters by customer, alone and with another filter', async () => {
      expect(ids(await orders({ customerId: ada.id, limit: 100 })).sort()).toEqual(
        sorted('o1', 'o2', 'o3'),
      );
      expect(ids(await orders({ customerId: bob.id, limit: 100 }))).toEqual([placed.o4]);
      expect(ids(await orders({ customerId: ada.id, status: 'paid' }))).toEqual([placed.o1]);
      expect((await orders({ customerId: randomUUID() })).items).toEqual([]);
    });

    it('filters by coupon, whatever the redemption status', async () => {
      expect(ids(await orders({ couponId, limit: 100 })).sort()).toEqual(sorted('o1', 'o3'));
      expect(ids(await orders({ couponId, status: 'expired' }))).toEqual([placed.o3]);
      expect((await orders({ couponId: randomUUID() })).items).toEqual([]);
    });

    it('filters by a product that has a line on the order', async () => {
      expect(ids(await orders({ productId: p1.id, limit: 100 })).sort()).toEqual(
        sorted('o1', 'o3'),
      );
      expect(ids(await orders({ productId: p2.id, limit: 100 })).sort()).toEqual(
        sorted('o2', 'o3', 'o4'),
      );
      expect(ids(await orders({ productId: p2.id, customerId: bob.id }))).toEqual([placed.o4]);
    });

    it('pages every one of them by cursor, forward, back and from the last page', async () => {
      for (const [filter, expected] of [
        [{ customerId: ada.id }, sorted('o1', 'o2', 'o3')],
        [{ couponId }, sorted('o1', 'o3')],
        [{ productId: p2.id }, sorted('o2', 'o3', 'o4')],
      ] as const) {
        expect([...(await walk(orders, filter))].sort()).toEqual(expected);
        const first = await orders({ ...filter, limit: 1 });
        const second = await orders({ ...filter, limit: 1, cursor: first.nextCursor ?? '' });
        const back = await orders({ ...filter, limit: 1, cursor: second.prevCursor ?? '' });
        expect(ids(back)).toEqual(ids(first));
        const last = await orders({ ...filter, limit: 1, cursor: LAST_PAGE_CURSOR });
        expect(last.nextCursor).toBeNull();
        expect(last.items).toHaveLength(1);
      }
    });

    it('lists paid and refunded orders under the completed status, paged by cursor, and refuses another status cursor', async () => {
      await shop.query(`update orders set payment_status = 'refunded' where id = $1`, [placed.o4]);
      try {
        const both = sorted('o1', 'o4');
        expect(ids(await orders({ status: 'completed', limit: 100 })).sort()).toEqual(both);
        expect(ids(await orders({ status: 'paid', limit: 100 }))).toEqual([placed.o1]);
        expect(ids(await orders({ status: 'completed', customerId: bob.id }))).toEqual([placed.o4]);
        expect([...(await walk(orders, { status: 'completed' }))].sort()).toEqual(both);
        const first = await orders({ status: 'completed', limit: 1 });
        const second = await orders({
          status: 'completed',
          limit: 1,
          cursor: first.nextCursor ?? '',
        });
        const back = await orders({
          status: 'completed',
          limit: 1,
          cursor: second.prevCursor ?? '',
        });
        expect(ids(back)).toEqual(ids(first));
        const last = await orders({ status: 'completed', limit: 1, cursor: LAST_PAGE_CURSOR });
        expect(last.nextCursor).toBeNull();
        expect(last.items).toHaveLength(1);
        expect(
          await refused('/api/admin/orders', {
            status: 'paid',
            limit: 1,
            cursor: first.nextCursor ?? '',
          }),
        ).toBe('INVALID_CURSOR');
      } finally {
        await shop.query(`update orders set payment_status = 'paid' where id = $1`, [placed.o4]);
      }
    });

    it('refuses a cursor made for another filter with 400 INVALID_CURSOR', async () => {
      for (const [made, used] of [
        [{ customerId: ada.id }, { customerId: bob.id }],
        [{ customerId: ada.id }, {}],
        [{}, { couponId }],
        [{ couponId }, { couponId: randomUUID() }],
        [{ productId: p1.id }, { productId: p2.id }],
      ] as const) {
        const first = await orders({ ...made, limit: 1 });
        expect(first.nextCursor).not.toBeNull();
        expect(
          await refused('/api/admin/orders', { ...used, cursor: first.nextCursor ?? '' }),
        ).toBe('INVALID_CURSOR');
      }
    });

    it('answers an ID that is not a UUID with a validation error', async () => {
      for (const name of ['customerId', 'couponId', 'productId']) {
        expect(await refused('/api/admin/orders', { [name]: 'not-an-id' })).toBe(
          'VALIDATION_FAILED',
        );
      }
    });
  });

  describe('order detail', () => {
    it('names the coupon an order used, and none for an order without one', async () => {
      const detail = async (orderId: string) =>
        (await get(`/api/admin/orders/${orderId}`).expect(200)).body;
      expect((await detail(placed.o1)).couponId).toBe(couponId);
      expect((await detail(placed.o2)).couponId).toBeNull();
    });
  });

  describe('transactions', () => {
    it('filters by customer and by order', async () => {
      const attempts = await transactions({ customerId: ada.id, limit: 100 });
      expect(attempts.items).toHaveLength(3);
      expect(attempts.items.every((a) => a.customer?.id === ada.id)).toBe(true);
      expect((await transactions({ customerId: bob.id })).items).toHaveLength(1);

      const ofO1 = await transactions({ orderId: placed.o1, limit: 100 });
      expect(ofO1.items.map((a) => a.outcome).sort()).toEqual(['failed', 'succeeded']);
      expect((await transactions({ orderId: placed.o3 })).items).toEqual([]);
      expect((await transactions({ orderId: placed.o1, customerId: bob.id })).items).toEqual([]);
    });

    it('pages by cursor and refuses a cursor of another filter', async () => {
      const all = ids(await transactions({ customerId: ada.id, limit: 100 }));
      expect(await walk(transactions, { customerId: ada.id })).toEqual(all);
      const ofOrder = ids(await transactions({ orderId: placed.o1, limit: 100 }));
      expect(await walk(transactions, { orderId: placed.o1 })).toEqual(ofOrder);

      const first = await transactions({ customerId: ada.id, limit: 1 });
      const others: Params[] = [{ customerId: bob.id }, { orderId: placed.o1 }, {}];
      for (const used of others) {
        expect(
          await refused('/api/admin/transactions', { ...used, cursor: first.nextCursor ?? '' }),
        ).toBe('INVALID_CURSOR');
      }
      const last = await transactions({ orderId: placed.o1, limit: 1, cursor: LAST_PAGE_CURSOR });
      expect(last.nextCursor).toBeNull();
      expect(last.items).toHaveLength(1);
    });

    it('answers an ID that is not a UUID with a validation error', async () => {
      expect(await refused('/api/admin/transactions', { orderId: 'x' })).toBe('VALIDATION_FAILED');
      expect(await refused('/api/admin/transactions', { customerId: 'x' })).toBe(
        'VALIDATION_FAILED',
      );
    });
  });

  describe('refunds', () => {
    it('filters by customer and by order, rejected refunds included', async () => {
      expect((await refunds({ customerId: ada.id })).items).toHaveLength(2);
      expect((await refunds({ customerId: bob.id })).items.map((r) => r.orderId)).toEqual([
        placed.o4,
      ]);
      const ofO1 = await refunds({ orderId: placed.o1 });
      expect(ofO1.items.map((r) => r.status).sort()).toEqual(['rejected', 'requested']);
      expect((await refunds({ orderId: placed.o1, status: 'open' })).items).toHaveLength(1);
      expect((await refunds({ orderId: placed.o2 })).items).toEqual([]);
    });

    it('pages by cursor and refuses a cursor of another filter', async () => {
      const all = ids(await refunds({ customerId: ada.id }));
      expect(await walk(refunds, { customerId: ada.id })).toEqual(all);
      expect(await walk(refunds, { orderId: placed.o1 })).toHaveLength(2);

      const first = await refunds({ customerId: ada.id, limit: 1 });
      expect(first.nextCursor).not.toBeNull();
      const others: Params[] = [
        { customerId: bob.id },
        { orderId: placed.o1 },
        {},
        { status: 'open' },
      ];
      for (const used of others) {
        expect(
          await refused('/api/admin/refunds', { ...used, cursor: first.nextCursor ?? '' }),
        ).toBe('INVALID_CURSOR');
      }
      const last = await refunds({ customerId: ada.id, limit: 1, cursor: LAST_PAGE_CURSOR });
      expect(last.nextCursor).toBeNull();
      expect(last.prevCursor).not.toBeNull();
    });

    it('answers an ID that is not a UUID with a validation error', async () => {
      expect(await refused('/api/admin/refunds', { orderId: 'x' })).toBe('VALIDATION_FAILED');
      expect(await refused('/api/admin/refunds', { customerId: 'x' })).toBe('VALIDATION_FAILED');
    });
  });

  describe('customers', () => {
    it('filters to one customer by ID, with the other filters on top', async () => {
      expect(ids(await customers({ id: ada.id }))).toEqual([ada.id]);
      expect(ids(await customers({ id: ada.id.toUpperCase() }))).toEqual([ada.id]);
      expect((await customers({ id: randomUUID() })).items).toEqual([]);
      expect((await customers({ id: ada.id, status: 'suspended' })).items).toEqual([]);
      expect(ids(await customers({ id: ada.id, search: ada.email }))).toEqual([ada.id]);
    });

    it('pages and refuses a cursor of another filter', async () => {
      expect(await walk(customers, { id: ada.id })).toEqual([ada.id]);
      const everyone = await customers({ limit: 1 });
      expect(everyone.nextCursor).not.toBeNull();
      expect(
        await refused('/api/admin/customers', { id: ada.id, cursor: everyone.nextCursor ?? '' }),
      ).toBe('INVALID_CURSOR');
      const last = await customers({ id: ada.id, limit: 1, cursor: LAST_PAGE_CURSOR });
      expect(ids(last)).toEqual([ada.id]);
    });

    it('answers an ID that is not a UUID with a validation error', async () => {
      expect(await refused('/api/admin/customers', { id: 'x' })).toBe('VALIDATION_FAILED');
    });
  });

  describe('products', () => {
    it('filters to one product by ID, pages and refuses a cursor of another filter', async () => {
      expect(ids(await products({ id: p1.id }))).toEqual([p1.id]);
      expect((await products({ id: randomUUID() })).items).toEqual([]);
      expect(await walk(products, { id: p2.id })).toEqual([p2.id]);
      const first = await products({ limit: 1 });
      expect(first.nextCursor).not.toBeNull();
      expect(
        await refused('/api/admin/products', { id: p1.id, cursor: first.nextCursor ?? '' }),
      ).toBe('INVALID_CURSOR');
      expect(await refused('/api/admin/products', { id: 'x' })).toBe('VALIDATION_FAILED');
    });
  });

  describe('failed emails', () => {
    it('names the customer a recipient belongs to, and none for an unknown address', async () => {
      const unknown = `nobody-${randomUUID()}@example.com`;
      for (const to of [ada.email, unknown]) {
        await shop.query(
          `insert into email_outbox (type, to_email, status, attempts, last_error, failed_at)
           values ('test', $1, 'failed', 3, 'boom', now())`,
          [to],
        );
      }
      const page = await failedEmails({ limit: 100 });
      expect(page.items.find((email) => email.to === ada.email)?.customerId).toBe(ada.id);
      expect(page.items.find((email) => email.to === unknown)?.customerId).toBeNull();
    });
  });

  it('fills orders.coupon_id from the redemptions when the migration backfill runs on rows that lack it', async () => {
    const migration = readFileSync(
      new URL('../../drizzle/0014_admin_link_filters.sql', import.meta.url),
      'utf8',
    );
    const backfill = migration
      .split('--> statement-breakpoint')
      .find((sql) => /^\s*UPDATE/.test(sql));
    expect(backfill).toBeDefined();
    await shop.query('update orders set coupon_id = null where id = any($1)', [
      [placed.o1, placed.o3],
    ]);
    await shop.query(backfill ?? '');
    const rows = await shop.query(
      `select count(*)::int n from orders o join coupon_redemptions r on r.order_id = o.id
        where o.coupon_id is distinct from r.coupon_id`,
    );
    expect(rows[0].n).toBe(0);
    expect(ids(await orders({ couponId, limit: 100 })).sort()).toEqual(
      [placed.o1, placed.o3].sort(),
    );
  });
});
