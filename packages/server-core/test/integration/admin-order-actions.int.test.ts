import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IDEMPOTENCY_KEY_HEADER,
  adminOrderActionResponseSchema,
  problemDetailsSchema,
} from '@fena-test-task/shared';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { createDatabase } from '../../src/infrastructure/database';
import { seedEmailTemplates } from '../../src/modules/notifications';
import { seedSettings } from '../../src/modules/settings';

describe('what an admin can do to an order', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let shop: ShopHarness;
  let adminCookie: string;
  let adminId: string;

  const problem = (response: { body: unknown }) => problemDetailsSchema.parse(response.body);
  const act = (orderId: string, action: string, key: string | null = randomUUID()) => {
    const request = shop.asAdmin(adminCookie)('post', `/api/admin/orders/${orderId}/${action}`);
    return (key ? request.set(IDEMPOTENCY_KEY_HEADER, key) : request).send({});
  };
  const auditRows = (orderId: string, action: string) =>
    shop.query(
      `select actor_type, actor_id, metadata from audit_logs where target_type = 'order' and target_id = $1 and action = $2 order by id`,
      [orderId, action],
    );
  const statusOf = async (orderId: string) =>
    (await shop.query('select payment_status s from orders where id = $1', [orderId]))[0].s;
  const placed = async (quantity = 2) => {
    const customer = await shop.newCustomer();
    const product = await shop.newProduct({ inStock: 10 });
    const order = await shop.placeOrder(customer, [{ productId: product.id, quantity }]);
    return { customer, product, order };
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    api = await createApiTestApp();
    shop = createShopHarness(api);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  describe('expire now', () => {
    it('closes a pending order: status, stock, coupon counter and an audit row with before and after', async () => {
      const { customer, product, order } = await placed(3);
      expect(await shop.stockOf(product.id)).toBe(7);

      const response = await act(order.order.id, 'expire').expect(200);
      expect(adminOrderActionResponseSchema.parse(response.body)).toEqual({
        action: 'expire',
        orderId: order.order.id,
      });
      expect(await statusOf(order.order.id)).toBe('expired');
      expect(await shop.stockOf(product.id)).toBe(10);
      expect(
        (
          await shop.query('select abandoned_orders_count n from customers where id = $1', [
            customer.id,
          ])
        )[0].n,
      ).toBe(1);
      const [row] = await auditRows(order.order.id, 'order.expired');
      expect(row).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      expect(row.metadata).toMatchObject({
        trigger: 'admin',
        changes: { status: { from: 'pending', to: 'expired' } },
      });
    });

    it('does the work once for one key and refuses a second try with another', async () => {
      const { product, order } = await placed();
      const key = randomUUID();
      await act(order.order.id, 'expire', key).expect(200);
      const replay = await act(order.order.id, 'expire', key).expect(200);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(await auditRows(order.order.id, 'order.expired')).toHaveLength(1);
      expect(await shop.stockOf(product.id)).toBe(10);

      const again = await act(order.order.id, 'expire').expect(409);
      expect(problem(again).code).toBe('ORDER_NOT_PENDING');
      expect(await shop.stockOf(product.id)).toBe(10);
    });

    it('refuses a paid order, a missing key, an unknown order and a bad ID', async () => {
      const { order } = await placed();
      await shop.payWithToken(order).expect(200);
      expect(problem(await act(order.order.id, 'expire').expect(409)).code).toBe(
        'ORDER_NOT_PENDING',
      );
      expect(await statusOf(order.order.id)).toBe('paid');
      expect(problem(await act(order.order.id, 'expire', null).expect(400)).code).toBe(
        'IDEMPOTENCY_KEY_REQUIRED',
      );
      await act(randomUUID(), 'expire').expect(404);
      await act('not-a-uuid', 'expire').expect(404);
    });

    it('lets exactly one of a payment and an expire win, and keeps the stock right', async () => {
      const { product, order } = await placed(4);
      const [paid, expired] = await Promise.all([
        shop.payWithToken(order),
        act(order.order.id, 'expire'),
      ]);
      expect([paid.status, expired.status].sort()).toEqual([200, 409]);
      const status = await statusOf(order.order.id);
      expect(status).toBe(paid.status === 200 ? 'paid' : 'expired');
      expect(await shop.stockOf(product.id)).toBe(status === 'paid' ? 6 : 10);
    });
  });

  describe('resend the confirmation', () => {
    const confirmations = (orderId: string) =>
      shop.query(
        `select to_email, variables from email_outbox where type = 'order_confirmation' and target_id = $1 order by created_at`,
        [orderId],
      );

    it('queues one more confirmation to the address on the order, with the order link', async () => {
      const { customer, order } = await placed();
      await shop.payWithToken(order).expect(200);
      expect(await confirmations(order.order.id)).toHaveLength(1);

      await act(order.order.id, 'resend-confirmation').expect(200);
      const rows = await confirmations(order.order.id);
      expect(rows).toHaveLength(2);
      expect(rows[1]?.to_email).toBe(customer.email);
      expect(rows[1]?.variables.orderUrl).toMatch(new RegExp(`/orders/${order.order.id}$`));
      const [audit] = await auditRows(order.order.id, 'order.confirmation_resent');
      expect(audit).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      expect(JSON.stringify(audit)).not.toContain(customer.email);
    });

    it('sends once for one key', async () => {
      const { order } = await placed();
      await shop.payWithToken(order).expect(200);
      const key = randomUUID();
      await act(order.order.id, 'resend-confirmation', key).expect(200);
      const replay = await act(order.order.id, 'resend-confirmation', key).expect(200);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      expect(await confirmations(order.order.id)).toHaveLength(2);
    });

    it('refuses an order that was never paid', async () => {
      const { order } = await placed();
      const refused = await act(order.order.id, 'resend-confirmation').expect(409);
      expect(problem(refused).code).toBe('ORDER_NOT_PAID');
      expect(await confirmations(order.order.id)).toHaveLength(0);
    });

    it('refuses an order whose customer deleted the account', async () => {
      const { customer, order } = await placed();
      await shop.payWithToken(order).expect(200);
      await shop.asAdmin(adminCookie)('delete', `/api/admin/customers/${customer.id}`).expect(200);
      const refused = await act(order.order.id, 'resend-confirmation').expect(409);
      expect(problem(refused).code).toBe('EMAIL_RECIPIENT_DELETED');
    });
  });

  describe('open a refund for the customer', () => {
    it('opens the refund as an admin, audited with the status from nothing to requested', async () => {
      const { order } = await placed();
      await shop.payWithToken(order).expect(200);

      const response = await act(order.order.id, 'refund').expect(201);
      expect(adminOrderActionResponseSchema.parse(response.body).action).toBe('open_refund');
      const [refund] = await shop.query(
        'select id, status, amount_minor from refunds where order_id = $1',
        [order.order.id],
      );
      expect(refund).toMatchObject({
        status: 'requested',
        amount_minor: String(order.order.totalMinor),
      });
      const [audit] = await auditRows(order.order.id, 'refund.requested');
      expect(audit).toMatchObject({ actor_type: 'admin', actor_id: adminId });
      expect(audit.metadata).toMatchObject({
        refundId: refund.id,
        onBehalfOfCustomer: true,
        changes: { status: { from: null, to: 'requested' } },
      });
    });

    it('opens one refund for one key and refuses a second request, a pending order and an unpaid one', async () => {
      const { order } = await placed();
      await shop.payWithToken(order).expect(200);
      const key = randomUUID();
      await act(order.order.id, 'refund', key).expect(201);
      const replay = await act(order.order.id, 'refund', key).expect(201);
      expect(replay.headers['idempotent-replayed']).toBe('true');
      const second = await act(order.order.id, 'refund').expect(409);
      expect(problem(second).code).toBe('REFUND_ALREADY_EXISTS');
      expect(
        await shop.count('select count(*) n from refunds where order_id = $1', [order.order.id]),
      ).toBe(1);

      const pending = await placed();
      const refused = await act(pending.order.order.id, 'refund').expect(409);
      expect(problem(refused).code).toBe('REFUND_ORDER_NOT_PAID');
    });

    it('applies the refund window like the customer path', async () => {
      const { order } = await placed();
      await shop.payWithToken(order).expect(200);
      await shop.query(`update orders set paid_at = now() - interval '400 days' where id = $1`, [
        order.order.id,
      ]);
      expect(problem(await act(order.order.id, 'refund').expect(409)).code).toBe(
        'REFUND_WINDOW_CLOSED',
      );
    });
  });
});
