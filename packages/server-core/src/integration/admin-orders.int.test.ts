import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IDEMPOTENCY_KEY_HEADER,
  adminAuditListResponseSchema,
  adminOrderDetailSchema,
  adminOrderListResponseSchema,
  adminTransactionListResponseSchema,
  orderReference,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../testing/app';
import { createTestEnvironment, type TestEnvironment } from '../testing/environment';
import { createShopHarness, type ShopHarness } from '../testing/shop';
import { seedAdmins } from '../modules/admins';
import { createDatabase } from '../modules/database';
import { seedSettings } from '../modules/settings';

describe('admin orders, transactions and audit log (AC-2, AC-3, AC-10)', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let adminId: string;

  const get = (path: string, query: Record<string, string | number> = {}) =>
    shop
      .http()
      .get(path)
      .query(query)
      .set('Cookie', adminCookie)
      .set('X-Forwarded-For', shop.freshIp());
  const orderList = async (query: Record<string, string | number> = {}) =>
    adminOrderListResponseSchema.parse((await get('/api/admin/orders', query).expect(200)).body);
  const transactionList = async (query: Record<string, string | number> = {}) =>
    adminTransactionListResponseSchema.parse(
      (await get('/api/admin/transactions', query).expect(200)).body,
    );
  const auditList = async (query: Record<string, string | number> = {}) =>
    adminAuditListResponseSchema.parse((await get('/api/admin/audit', query).expect(200)).body);

  const placeFor = async (
    customer: Awaited<ReturnType<ShopHarness['newCustomer']>>,
    quantity = 1,
    price = 10000,
  ) => {
    const product = await shop.newProduct({ priceList: { gbpMinor: price, eurMinor: price } });
    return shop.placeOrder(customer, [{ productId: product.id, quantity }]);
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedAdmins(db);
    adminId = (await shop.query(`select id from admins where email = 'seed-admin@example.com'`))[0]
      .id;
    adminCookie = await shop.sessionCookie('admin', adminId);
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('orders list (AC-2)', () => {
    // Five orders with known statuses, currencies, totals and emails.
    const made: { id: string; email: string; status: string; currency: string; total: number }[] =
      [];

    beforeAll(async () => {
      const gb = await shop.newCustomer('GB');
      const ie = await shop.newCustomer('IE');
      const specs = [
        { customer: gb, quantity: 1, status: 'pending' },
        { customer: gb, quantity: 2, status: 'paid' },
        { customer: ie, quantity: 3, status: 'expired' },
        { customer: ie, quantity: 4, status: 'pending' },
        { customer: gb, quantity: 5, status: 'paid' },
      ] as const;
      for (const [index, spec] of specs.entries()) {
        const placed = await placeFor(spec.customer, spec.quantity);
        if (spec.status === 'paid') await shop.payWithToken(placed).expect(200);
        if (spec.status === 'expired') {
          await shop.query(
            `update orders set expires_at = now() - interval '1 minute' where id = $1`,
            [placed.order.id],
          );
          await shop.query(`update orders set payment_status = 'expired' where id = $1`, [
            placed.order.id,
          ]);
        }
        // Spread the creation times over distinct days.
        await shop.query(
          `update orders set created_at = now() - make_interval(days => $2::int) where id = $1`,
          [placed.order.id, (specs.length - index) * 3],
        );
        made.push({
          id: placed.order.id,
          email: spec.customer.email,
          status: spec.status,
          currency: spec.customer.orderCurrency,
          total: placed.order.totalMinor,
        });
      }
    });

    const ids = (page: { orders: { id: string }[] }) => page.orders.map((order) => order.id);
    const mine = new Set<string>();
    beforeAll(() => made.forEach((order) => mine.add(order.id)));
    const onlyMine = (page: { orders: { id: string }[] }) => ids(page).filter((id) => mine.has(id));

    it('lists orders with their status, currency, total and the email stored on the order', async () => {
      const page = await orderList({ pageSize: 100 });
      expect(page.total).toBeGreaterThanOrEqual(5);
      const row = page.orders.find((order) => order.id === made[1]?.id);
      expect(row).toMatchObject({
        status: 'paid',
        currency: 'GBP',
        customerEmail: made[1]?.email,
        totalMinor: made[1]?.total,
        itemCount: 2,
      });
      expect(row?.paidAt).not.toBeNull();
    });

    it('filters by status, currency and date, alone and together', async () => {
      const paid = await orderList({ status: 'paid', pageSize: 100 });
      expect(paid.orders.every((order) => order.status === 'paid')).toBe(true);
      expect(onlyMine(paid).sort()).toEqual([made[1]?.id, made[4]?.id].sort());

      const eur = await orderList({ currency: 'EUR', pageSize: 100 });
      expect(eur.orders.every((order) => order.currency === 'EUR')).toBe(true);
      expect(onlyMine(eur).sort()).toEqual([made[2]?.id, made[3]?.id].sort());

      const both = await orderList({ currency: 'EUR', status: 'pending', pageSize: 100 });
      expect(onlyMine(both)).toEqual([made[3]?.id]);

      // created_at of the five orders: 15, 12, 9, 6 and 3 days ago.
      const day = (daysAgo: number) =>
        new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
      const window = await orderList({ from: day(13), to: day(8), pageSize: 100 });
      expect(onlyMine(window).sort()).toEqual([made[1]?.id, made[2]?.id].sort());
      expect(
        (await orderList({ from: day(2), pageSize: 100 })).orders.some((order) =>
          mine.has(order.id),
        ),
      ).toBe(false);
      expect(onlyMine(await orderList({ to: day(14), pageSize: 100 }))).toEqual([made[0]?.id]);
    });

    it('searches by order ID, by the order number (first 8 characters) and by the email on the order', async () => {
      const target = made[3]!;
      expect(ids(await orderList({ search: target.id }))).toEqual([target.id]);
      // The full ID (an equality on the primary key) and the order number (a range of it) ignore case.
      expect(ids(await orderList({ search: target.id.toUpperCase() }))).toEqual([target.id]);
      expect(ids(await orderList({ search: orderReference(target.id) }))).toEqual([target.id]);
      expect(ids(await orderList({ search: orderReference(target.id).toLowerCase() }))).toEqual([
        target.id,
      ]);
      expect((await orderList({ search: randomUUID() })).total).toBe(0);
      expect(ids(await orderList({ search: target.id.slice(0, 13).toUpperCase() }))).toContain(
        target.id,
      );
      const byEmail = await orderList({
        search: target.email.toUpperCase().slice(0, 20),
        pageSize: 100,
      });
      expect(onlyMine(byEmail).sort()).toEqual(
        made
          .filter((order) => order.email === target.email)
          .map((order) => order.id)
          .sort(),
      );
      expect((await orderList({ search: 'nobody-has-this-8d41' })).total).toBe(0);
    });

    it('treats % and _ in a search as plain characters', async () => {
      expect((await orderList({ search: '%' })).total).toBe(0);
      expect((await orderList({ search: '_' })).total).toBe(0);
    });

    it('pages on the server: a page is a slice, the total covers every match, and pages never overlap', async () => {
      const everything = await orderList({ pageSize: 100 });
      const first = await orderList({ pageSize: 2, page: 1 });
      const second = await orderList({ pageSize: 2, page: 2 });
      expect(first.orders).toHaveLength(2);
      expect(first.total).toBe(everything.total);
      expect(first.page).toBe(1);
      expect(second.page).toBe(2);
      expect(ids(first)).toEqual(ids(everything).slice(0, 2));
      expect(ids(second)).toEqual(ids(everything).slice(2, 4));
      expect((await orderList({ pageSize: 2, page: 999 })).orders).toEqual([]);
    });

    it('sorts on the server, in both directions, with a stable tie break', async () => {
      const asc = await orderList({ sort: 'totalMinor', dir: 'asc', pageSize: 100 });
      const totals = asc.orders.map((order) => order.totalMinor);
      expect(totals).toEqual([...totals].sort((a, b) => a - b));
      const desc = await orderList({ sort: 'totalMinor', dir: 'desc', pageSize: 100 });
      expect(desc.orders.map((order) => order.totalMinor)).toEqual(
        [...totals].sort((a, b) => b - a),
      );

      const newest = await orderList({ sort: 'createdAt', dir: 'desc', pageSize: 100 });
      const times = newest.orders.map((order) => order.createdAt);
      expect(times).toEqual([...times].sort().reverse());

      const byStatus = await orderList({ sort: 'status', dir: 'asc', pageSize: 100 });
      const statuses = byStatus.orders.map((order) => order.status);
      expect(statuses).toEqual([...statuses].sort());
    });

    it('rejects an unknown sort column, a bad date and a page size over the limit', async () => {
      const bad: Record<string, string | number>[] = [
        { sort: 'email' },
        { from: '04-12-2026' },
        { pageSize: 500 },
        { page: 0 },
        { status: 'shipped' },
      ];
      for (const query of bad) {
        const response = await get('/api/admin/orders', query).expect(400);
        expect(problemDetailsSchema.parse(response.body).code).toBe('VALIDATION_FAILED');
      }
    });
  });

  describe('order detail (AC-2)', () => {
    it('shows lines, totals, every payment attempt, the refund and the full timeline', async () => {
      const customer = await shop.newCustomer('GB');
      const product = await shop.newProduct({ priceList: { gbpMinor: 12000 }, inStock: 10 });
      const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 2 }]);
      await shop.payWithToken(placed, 'failure').expect(200);
      await shop.payWithToken(placed, 'success').expect(200);
      const customerCookie = await shop.sessionCookie('customer', customer.id);
      await shop
        .http()
        .post(`/api/orders/${placed.order.id}/refund`)
        .set('Cookie', customerCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
        .send({})
        .expect(201);
      const refundId = (
        await shop.query(`select id from refunds where order_id = $1`, [placed.order.id])
      )[0].id;
      await shop
        .http()
        .post(`/api/admin/refunds/${refundId}/approve`)
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({})
        .expect(200);

      const detail = adminOrderDetailSchema.parse(
        (await get(`/api/admin/orders/${placed.order.id}`).expect(200)).body,
      );
      expect(detail.order).toMatchObject({
        id: placed.order.id,
        status: 'paid',
        currency: 'GBP',
        subtotalMinor: 24000,
        vatMinor: 4800,
        totalMinor: 28800,
        lines: [expect.objectContaining({ productId: product.id, quantity: 2, totalMinor: 28800 })],
      });
      expect(detail.customer).toEqual({
        id: customer.id,
        name: customer.name,
        email: customer.email,
      });
      expect(detail.paidAt).not.toBeNull();
      expect(detail.payments.map((payment) => [payment.outcome, payment.reason !== null])).toEqual([
        ['failed', true],
        ['succeeded', false],
      ]);
      expect(detail.payments[1]).toMatchObject({
        amountMinor: 28800,
        currency: 'GBP',
        orderId: placed.order.id,
      });
      expect(detail.refund).toMatchObject({
        orderId: placed.order.id,
        status: 'approved',
        amountMinor: 28800,
      });
      expect(detail.timeline.map((entry) => entry.action)).toEqual([
        'order.created',
        'payment.attempt_failed',
        'payment.attempt_succeeded',
        'order.paid',
        'refund.requested',
        'refund.approved',
      ]);
      // The admin timeline carries what the customer's does not: who did it, and the details.
      const approved = detail.timeline.at(-1);
      expect(approved?.actor).toMatchObject({
        type: 'admin',
        id: adminId,
        label: expect.stringContaining('seed-admin@example.com'),
      });
      expect(detail.timeline[0]?.actor.type).toBe('anonymous');
    });

    it('answers 404 for an order that does not exist or an ID that is no UUID', async () => {
      await get(`/api/admin/orders/${randomUUID()}`).expect(404);
      await get('/api/admin/orders/not-a-uuid').expect(404);
    });

    it('shows an order with no payment attempts and no refund', async () => {
      const placed = await placeFor(await shop.newCustomer());
      const detail = adminOrderDetailSchema.parse(
        (await get(`/api/admin/orders/${placed.order.id}`).expect(200)).body,
      );
      expect(detail.payments).toEqual([]);
      expect(detail.refund).toBeNull();
      expect(detail.paidAt).toBeNull();
      expect(detail.timeline.map((entry) => entry.action)).toEqual(['order.created']);
    });
  });

  describe('transactions (AC-3)', () => {
    let paid: Awaited<ReturnType<ShopHarness['placeOrder']>>;
    let declined: Awaited<ReturnType<ShopHarness['placeOrder']>>;
    let eur: Awaited<ReturnType<ShopHarness['placeOrder']>>;

    beforeAll(async () => {
      paid = await placeFor(await shop.newCustomer('GB'), 1, 15000);
      declined = await placeFor(await shop.newCustomer('GB'), 3, 15000);
      eur = await placeFor(await shop.newCustomer('IE'), 1, 5000);
      await shop.payWithToken(paid).expect(200);
      await shop.payWithToken(declined, 'failure').expect(200);
      await shop.payWithToken(declined, 'failure').expect(200);
      await shop.payWithToken(eur).expect(200);
    });

    it('lists payment attempts with the order, amount, outcome and time', async () => {
      const page = await transactionList({ search: paid.order.id });
      expect(page.total).toBe(1);
      expect(page.transactions[0]).toMatchObject({
        orderId: paid.order.id,
        amountMinor: paid.order.totalMinor,
        currency: 'GBP',
        outcome: 'succeeded',
        reason: null,
        provider: expect.any(String),
        customer: { email: expect.stringContaining('@example.com') },
      });
      expect(Number.isNaN(Date.parse(page.transactions[0]?.createdAt ?? ''))).toBe(false);
    });

    it('shows the reason of a failed attempt and every attempt of an order', async () => {
      const page = await transactionList({ search: declined.order.id });
      expect(page.total).toBe(2);
      expect(page.transactions.every((t) => t.outcome === 'failed' && t.reason !== null)).toBe(
        true,
      );
      expect(new Set(page.transactions.map((t) => t.reason)).size).toBe(2); // the mock rotates reasons
    });

    it('filters by outcome and currency, sorts by amount and pages on the server', async () => {
      const failed = await transactionList({ outcome: 'failed', pageSize: 100 });
      expect(failed.transactions.every((t) => t.outcome === 'failed')).toBe(true);
      expect(failed.transactions.some((t) => t.orderId === declined.order.id)).toBe(true);

      const euros = await transactionList({ currency: 'EUR', pageSize: 100 });
      expect(euros.transactions.map((t) => t.orderId)).toContain(eur.order.id);
      expect(euros.transactions.every((t) => t.currency === 'EUR')).toBe(true);

      const asc = await transactionList({ sort: 'amountMinor', dir: 'asc', pageSize: 100 });
      const amounts = asc.transactions.map((t) => t.amountMinor);
      expect(amounts).toEqual([...amounts].sort((a, b) => a - b));

      const all = await transactionList({ pageSize: 100 });
      const slice = await transactionList({ pageSize: 2, page: 2 });
      expect(slice.total).toBe(all.total);
      expect(slice.transactions.map((t) => t.id)).toEqual(
        all.transactions.slice(2, 4).map((t) => t.id),
      );
    });

    it('filters by date', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      expect(
        (await transactionList({ from: today, to: today, pageSize: 100 })).total,
      ).toBeGreaterThanOrEqual(4);
      expect((await transactionList({ from: tomorrow })).total).toBe(0);
    });
  });

  describe('audit log (AC-10)', () => {
    it('filters by category, actor, target, outcome and date, and carries each row metadata', async () => {
      const customer = await shop.newCustomer('GB');
      const placed = await placeFor(customer, 1, 9000);
      await shop.payWithToken(placed, 'failure').expect(200);
      await shop.payWithToken(placed).expect(200);
      // An admin change, for the actor filter and the before and after metadata.
      await shop
        .http()
        .patch('/api/admin/settings')
        .set('Cookie', adminCookie)
        .set('X-Forwarded-For', shop.freshIp())
        .send({ maxQuantityPerLine: 42 })
        .expect(200);

      const byTarget = await auditList({
        targetType: 'order',
        targetId: placed.order.id,
        dir: 'asc',
      });
      expect(byTarget.entries.map((entry) => entry.action)).toEqual([
        'order.created',
        'payment.attempt_failed',
        'payment.attempt_succeeded',
        'order.paid',
      ]);
      expect(byTarget.total).toBe(4);
      expect(byTarget.entries[1]).toMatchObject({
        category: 'payment',
        outcome: 'failure',
        target: { type: 'order', id: placed.order.id },
        metadata: { reason: expect.any(String), attempt: 1 },
      });

      const payments = await auditList({ category: 'payment', targetId: placed.order.id });
      expect(payments.entries.map((entry) => entry.action).sort()).toEqual([
        'payment.attempt_failed',
        'payment.attempt_succeeded',
      ]);
      expect(payments.entries.every((entry) => entry.category === 'payment')).toBe(true);

      const byAction = await auditList({ action: 'order.paid', targetId: placed.order.id });
      expect(byAction.entries).toHaveLength(1);

      const byCustomer = await auditList({ actorType: 'customer', actorId: customer.id });
      expect(byCustomer.entries.every((entry) => entry.actor.id === customer.id)).toBe(true);

      const byAdmin = await auditList({ actorType: 'admin', actorId: adminId, category: 'system' });
      expect(byAdmin.entries[0]).toMatchObject({
        action: 'system.setting_updated',
        actor: {
          type: 'admin',
          id: adminId,
          label: expect.stringContaining('seed-admin@example.com'),
        },
        target: { type: 'setting', id: 'maxQuantityPerLine' },
        metadata: { changes: { maxQuantityPerLine: { from: 99, to: 42 } } },
      });

      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      expect((await auditList({ targetId: placed.order.id, from: today, to: today })).total).toBe(
        4,
      );
      expect((await auditList({ targetId: placed.order.id, from: tomorrow })).total).toBe(0);
      expect((await auditList({ targetId: placed.order.id, to: yesterday })).total).toBe(0);
      expect((await auditList({ targetId: placed.order.id, outcome: 'failure' })).total).toBe(1);
    });

    it('sorts by time in both directions and pages on the server', async () => {
      const newest = await auditList({ dir: 'desc', pageSize: 100 });
      const times = newest.entries.map((entry) => Date.parse(entry.occurredAt));
      expect(times).toEqual([...times].sort((a, b) => b - a));
      const oldest = await auditList({ dir: 'asc', pageSize: 100 });
      expect(oldest.entries[0]?.id).toBeLessThan(oldest.entries[1]?.id ?? 0);

      const first = await auditList({ pageSize: 3, page: 1 });
      const second = await auditList({ pageSize: 3, page: 2 });
      expect(first.total).toBe(newest.total);
      expect(first.entries.map((e) => e.id)).toEqual(newest.entries.slice(0, 3).map((e) => e.id));
      expect(second.entries.map((e) => e.id)).toEqual(newest.entries.slice(3, 6).map((e) => e.id));
    });

    it('labels system and anonymous actors and rejects unknown filter values', async () => {
      const labels = (await auditList({ actorType: 'anonymous', pageSize: 5 })).entries.map(
        (e) => e.actor.label,
      );
      expect(labels.every((label) => label === 'Visitor')).toBe(true);
      await get('/api/admin/audit', { category: 'weather' }).expect(400);
      await get('/api/admin/audit', { actorType: 'robot' }).expect(400);
      await get('/api/admin/audit', { from: 'yesterday' }).expect(400);
    });
  });
});
