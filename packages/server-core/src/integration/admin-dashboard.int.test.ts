import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dashboardResponseSchema, type DashboardRange } from '@fena-test-task/shared';
import { createApiTestApp } from '../testing/app';
import { createTestEnvironment, type TestEnvironment } from '../testing/environment';
import { createShopHarness, type ShopHarness } from '../testing/shop';
import { seedAdmins } from '../modules/admins';
import { createDatabase } from '../modules/database';
import { seedSettings } from '../modules/settings';

/** The dashboard formulas of AC-1, checked against a data set whose every number is worked out by hand. */
describe('admin dashboard (AC-1)', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;

  /**
   * Inserts an order straight into the table, so its created and paid times can be set to any day.
   * `paidDaysAgo` set means the order was paid then (its status is `paid`, or `refunded`).
   */
  const insertOrder = async (options: {
    status: 'pending' | 'paid' | 'expired' | 'refunded';
    currency: 'GBP' | 'EUR';
    totalMinor: number;
    createdDaysAgo: number;
    paidDaysAgo?: number;
    refundedDaysAgo?: number;
  }): Promise<string> => {
    const [row] = await shop.query(
      `insert into orders (customer_id, customer_email, currency, delivery_country, vat_rate_percent,
         subtotal_minor, discount_minor, net_minor, vat_minor, total_minor, payment_status, expires_at,
         paid_at, access_token_hash, created_at)
       values ($1, 'dash@example.com', $2, $3, 20, $4, 0, $4, 0, $4, $5, now() + interval '1 day',
         case when $6::int is null then null else now() - make_interval(days => $6::int) end, $7,
         now() - make_interval(days => $8::int))
       returning id`,
      [
        randomUUID(),
        options.currency,
        options.currency === 'GBP' ? 'GB' : 'IE',
        options.totalMinor,
        options.status,
        options.paidDaysAgo ?? null,
        randomUUID(),
        options.createdDaysAgo,
      ],
    );
    if (options.refundedDaysAgo !== undefined) {
      await shop.query(
        `insert into refunds (order_id, customer_id, amount_minor, currency, status, decided_by, decided_at,
           simulated_outcome, provider_reference, attempts, completed_at)
         values ($1, $2, $3, $4, 'refunded', $5, now(), 'success', 'mock_refund', 1,
           now() - make_interval(days => $6::int))`,
        [
          row.id,
          randomUUID(),
          options.totalMinor,
          options.currency,
          randomUUID(),
          options.refundedDaysAgo,
        ],
      );
    }
    return row.id;
  };

  const insertEmail = (status: string) =>
    shop.query(
      `insert into email_outbox (type, to_email, status, last_error, failed_at)
       values ('test', 'x@example.com', $1, $2, case when $1 = 'failed' then now() end)`,
      [status, status === 'failed' ? 'SMTP down' : null],
    );

  const dashboard = async (range?: DashboardRange) =>
    dashboardResponseSchema.parse(
      (
        await shop
          .http()
          .get('/api/admin/dashboard')
          .query(range ? { range } : {})
          .set('Cookie', adminCookie)
          .set('X-Forwarded-For', shop.freshIp())
          .expect(200)
      ).body,
    );

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdmins(db);
    const adminId = (
      await shop.query(`select id from admins where email = 'seed-admin@example.com'`)
    )[0].id;
    adminCookie = await shop.sessionCookie('admin', adminId);
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  it('is empty, with no rates, when there is nothing yet', async () => {
    expect(await dashboard()).toEqual({
      range: '7d',
      ordersByStatus: { pending: 0, paid: 0, expired: 0, refunded: 0 },
      conversion: { paid: 0, expired: 0, rate: null },
      refundRate: { refunded: 0, paid: 0, rate: null },
      failedEmails: 0,
      revenue: [],
    });
  });

  describe('with a worked data set', () => {
    beforeAll(async () => {
      // GBP
      await insertOrder({
        status: 'paid',
        currency: 'GBP',
        totalMinor: 10000,
        createdDaysAgo: 2,
        paidDaysAgo: 2,
      }); // A
      await insertOrder({
        status: 'refunded',
        currency: 'GBP',
        totalMinor: 5000,
        createdDaysAgo: 3,
        paidDaysAgo: 3,
        refundedDaysAgo: 1,
      }); // B
      await insertOrder({
        status: 'paid',
        currency: 'GBP',
        totalMinor: 20000,
        createdDaysAgo: 10,
        paidDaysAgo: 10,
      }); // C
      await insertOrder({
        status: 'refunded',
        currency: 'GBP',
        totalMinor: 7000,
        createdDaysAgo: 40,
        paidDaysAgo: 40,
        refundedDaysAgo: 2,
      }); // D
      await insertOrder({
        status: 'expired',
        currency: 'GBP',
        totalMinor: 3000,
        createdDaysAgo: 2,
      }); // E
      await insertOrder({
        status: 'pending',
        currency: 'GBP',
        totalMinor: 4000,
        createdDaysAgo: 1,
      }); // F
      // EUR
      await insertOrder({
        status: 'paid',
        currency: 'EUR',
        totalMinor: 8000,
        createdDaysAgo: 1,
        paidDaysAgo: 1,
      }); // G
      await insertOrder({
        status: 'expired',
        currency: 'EUR',
        totalMinor: 2000,
        createdDaysAgo: 20,
      }); // H
      for (const status of ['failed', 'failed', 'sent', 'pending', 'queued'])
        await insertEmail(status);
    });

    it('7 days: orders by status of orders created in the window', async () => {
      expect((await dashboard('7d')).ordersByStatus).toEqual({
        pending: 1, // F
        paid: 2, // A, G
        expired: 1, // E
        refunded: 1, // B
      });
    });

    it('7 days: conversion is paid over paid plus expired (a refunded order was paid), among orders created in the window', async () => {
      // paid A, G and refunded B = 3, expired E = 1
      expect((await dashboard('7d')).conversion).toEqual({ paid: 3, expired: 1, rate: 0.75 });
    });

    it('7 days: refund rate is refunded over paid, among orders paid in the window', async () => {
      // paid in the window: A, B, G. Refunded among them: B.
      const { refundRate } = await dashboard('7d');
      expect(refundRate).toMatchObject({ refunded: 1, paid: 3 });
      expect(refundRate.rate).toBeCloseTo(1 / 3, 10);
    });

    it('7 days: revenue is paid in the window minus refunded in the window, per currency, VAT included', async () => {
      // GBP: paid A 10000 + B 5000 = 15000. Refunded in the window: B 5000 + D 7000 (paid 40 days ago, refunded 2 days ago) = 12000.
      // EUR: paid G 8000, nothing refunded.
      expect((await dashboard('7d')).revenue).toEqual([
        { currency: 'GBP', paidMinor: 15000, refundedMinor: 12000, netMinor: 3000 },
        { currency: 'EUR', paidMinor: 8000, refundedMinor: 0, netMinor: 8000 },
      ]);
    });

    it('30 days', async () => {
      const data = await dashboard('30d');
      expect(data.ordersByStatus).toEqual({ pending: 1, paid: 3, expired: 2, refunded: 1 });
      expect(data.conversion.paid).toBe(4); // A, C, G and refunded B
      expect(data.conversion.expired).toBe(2); // E, H
      expect(data.conversion.rate).toBeCloseTo(4 / 6, 10);
      expect(data.refundRate).toMatchObject({ refunded: 1, paid: 4 }); // paid A, B, C, G
      expect(data.refundRate.rate).toBe(0.25);
      expect(data.revenue).toEqual([
        { currency: 'GBP', paidMinor: 35000, refundedMinor: 12000, netMinor: 23000 },
        { currency: 'EUR', paidMinor: 8000, refundedMinor: 0, netMinor: 8000 },
      ]);
    });

    it('all time', async () => {
      const data = await dashboard('all');
      expect(data.range).toBe('all');
      expect(data.ordersByStatus).toEqual({ pending: 1, paid: 3, expired: 2, refunded: 2 });
      expect(data.conversion).toMatchObject({ paid: 5, expired: 2 });
      expect(data.conversion.rate).toBeCloseTo(5 / 7, 10);
      expect(data.refundRate).toMatchObject({ refunded: 2, paid: 5 });
      expect(data.refundRate.rate).toBe(0.4);
      expect(data.revenue).toEqual([
        { currency: 'GBP', paidMinor: 42000, refundedMinor: 12000, netMinor: 30000 },
        { currency: 'EUR', paidMinor: 8000, refundedMinor: 0, netMinor: 8000 },
      ]);
    });

    it('never sums currencies: each currency has its own row and the figures stay apart', async () => {
      const { revenue } = await dashboard('all');
      expect(revenue.map((row) => row.currency).sort()).toEqual(['EUR', 'GBP']);
      expect(revenue.some((row) => row.paidMinor === 42000 + 8000)).toBe(false);
    });

    it('counts the failed emails now, whatever the window', async () => {
      for (const range of ['7d', '30d', 'all'] as const) {
        expect((await dashboard(range)).failedEmails).toBe(2);
      }
      await insertEmail('failed');
      expect((await dashboard('7d')).failedEmails).toBe(3);
    });

    it('defaults to 7 days and rejects an unknown range', async () => {
      expect((await dashboard()).range).toBe('7d');
      await shop
        .http()
        .get('/api/admin/dashboard?range=1y')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .expect(400);
    });
  });
});
