import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  adminAuditListResponseSchema,
  adminOrderListResponseSchema,
  adminTransactionListResponseSchema,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedSettings } from '../../src/modules/settings';

// The day filters read `from` and `to` as whole days in the admin's own time zone (`tz`), so a
// filter agrees with the times the admin panel shows. Europe/London switches to summer time at
// 01:00 UTC on 29 March 2026, which makes that day 23 hours long.
describe('admin day filters follow the time zone of the request', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let customerId: string;
  const orderAt: Record<string, string> = {};

  const get = (path: string, query: Record<string, string | number> = {}) =>
    shop.asAdmin(adminCookie)('get', path).query(query);
  const orderLabels = async (query: Record<string, string>) => {
    const page = adminOrderListResponseSchema.parse(
      (await get('/api/admin/orders', { customerId, limit: 100, ...query }).expect(200)).body,
    );
    const labelOf = new Map(Object.entries(orderAt).map(([label, id]) => [id, label]));
    return page.items.map((order) => labelOf.get(order.id)).sort();
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdminAccounts(db);
    ({ cookie: adminCookie } = await shop.adminSession());

    const customer = await shop.newCustomer('GB');
    customerId = customer.id;
    const product = await shop.newProduct({ inStock: 50 });
    const instants = {
      // 23:30 on 28 March in London (GMT), the last half hour of that day.
      'mar28-late': '2026-03-28T23:30:00Z',
      // Midnight starting 29 March in London, and 23:59 BST that evening (22:59 UTC).
      'mar29-first': '2026-03-29T00:00:00Z',
      'mar29-last': '2026-03-29T22:59:00Z',
      // 00:00 BST on 30 March, the first minute of the next day in London.
      'mar30-first': '2026-03-29T23:00:00Z',
      // A summer evening: 00:30 BST on 8 July is 23:30 UTC on 7 July.
      'jul8-early': '2026-07-07T23:30:00Z',
    };
    for (const [label, instant] of Object.entries(instants)) {
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
      await shop.query('update orders set created_at = $2 where id = $1', [
        placed.order.id,
        instant,
      ]);
      orderAt[label] = placed.order.id;
    }
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  it('reads the days as UTC when no zone is given, as before', async () => {
    expect(await orderLabels({ from: '2026-03-29', to: '2026-03-29' })).toEqual([
      'mar29-first',
      'mar29-last',
      'mar30-first',
    ]);
  });

  it('puts the 23 hour day of the clock change in one day, to the minute', async () => {
    const london = { tz: 'Europe/London' };
    expect(await orderLabels({ from: '2026-03-29', to: '2026-03-29', ...london })).toEqual([
      'mar29-first',
      'mar29-last',
    ]);
    expect(await orderLabels({ from: '2026-03-30', to: '2026-03-30', ...london })).toEqual([
      'mar30-first',
    ]);
    expect(await orderLabels({ from: '2026-03-28', to: '2026-03-28', ...london })).toEqual([
      'mar28-late',
    ]);
  });

  it('shows an order placed at 00:30 summer time under the local day, not the UTC one', async () => {
    expect(
      await orderLabels({ from: '2026-07-08', to: '2026-07-08', tz: 'Europe/London' }),
    ).toEqual(['jul8-early']);
    expect(await orderLabels({ from: '2026-07-08', to: '2026-07-08', tz: 'UTC' })).toEqual([]);
    expect(await orderLabels({ from: '2026-07-07', to: '2026-07-07', tz: 'UTC' })).toEqual([
      'jul8-early',
    ]);
  });

  it('reads a zone east of Greenwich and one west of it', async () => {
    // Auckland is on UTC+13 until April: 22:59 UTC on 29 March is already 11:59 on the 30th there.
    expect(
      await orderLabels({ from: '2026-03-30', to: '2026-03-30', tz: 'Pacific/Auckland' }),
    ).toEqual(['mar29-last', 'mar30-first']);
    // New York is on summer time from 8 March: 00:00 UTC on 29 March is 20:00 on the 28th there.
    expect(
      await orderLabels({ from: '2026-03-28', to: '2026-03-28', tz: 'America/New_York' }),
    ).toEqual(['mar28-late', 'mar29-first']);
  });

  it('applies the same zone to the transactions and the audit log', async () => {
    const transactions = adminTransactionListResponseSchema.parse(
      (
        await get('/api/admin/transactions', {
          customerId,
          tz: 'Europe/London',
          from: '2026-03-29',
        }).expect(200)
      ).body,
    );
    expect(transactions.items).toEqual([]);
    const audit = adminAuditListResponseSchema.parse(
      (
        await get('/api/admin/audit', {
          targetId: orderAt['mar28-late'] as string,
          tz: 'Asia/Tokyo',
          from: '2020-01-01',
        }).expect(200)
      ).body,
    );
    expect(audit.items.length).toBeGreaterThan(0);
  });

  it('refuses a zone that is not an IANA name, and binds the cursor to its zone', async () => {
    for (const tz of ['+01:00', 'Europe/Nowhere', 'BST']) {
      const response = await get('/api/admin/orders', { tz, from: '2026-03-29' }).expect(400);
      expect(problemDetailsSchema.parse(response.body).code).toBe('VALIDATION_FAILED');
    }
    const first = adminOrderListResponseSchema.parse(
      (
        await get('/api/admin/orders', {
          customerId,
          limit: 1,
          from: '2026-03-01',
          tz: 'Europe/London',
        }).expect(200)
      ).body,
    );
    expect(first.nextCursor).not.toBeNull();
    const other = await get('/api/admin/orders', {
      customerId,
      limit: 1,
      from: '2026-03-01',
      tz: 'Asia/Tokyo',
      cursor: first.nextCursor as string,
    }).expect(400);
    expect(problemDetailsSchema.parse(other.body).code).toBe('INVALID_CURSOR');
  });
});
