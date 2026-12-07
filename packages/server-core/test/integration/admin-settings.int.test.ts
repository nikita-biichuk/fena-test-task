import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  EMAIL_SAMPLE_VARIABLES,
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  IDEMPOTENCY_KEY_HEADER,
  SETTING_BOUNDS,
  SETTING_DEFAULTS,
  SETTING_KEYS,
  adminEmailListResponseSchema,
  adminSettingsResponseSchema,
  adminTemplateListResponseSchema,
  adminTemplateResponseSchema,
  problemDetailsSchema,
  quoteSchema,
  templatePreviewResponseSchema,
  type ProblemDetails,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { AuditService } from '../../src/modules/audit';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import {
  EMAIL_JOB_OPTIONS,
  OutboxRelayService,
  OutboxService,
  seedEmailTemplates,
} from '../../src/modules/notifications';
import { QueuesService } from '../../src/infrastructure/queue';
import { SettingsService, seedSettings } from '../../src/modules/settings';

// Fast retries so a test does not wait for the production backoff.
const FAST_JOB_OPTIONS = {
  attempts: 2,
  backoff: { type: 'exponential', delay: 50 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

describe('admin failed emails, settings and templates', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let mailpit: MailpitClient;
  let adminCookie: string;
  let adminId: string;
  let workerSettings: SettingsService;
  let outbox: OutboxService;
  let transactions: TransactionRunner;
  let relay: OutboxRelayService;
  let audit: AuditService;

  const call = (verb: 'get' | 'post' | 'put' | 'patch', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const problem = (response: { body: unknown }): ProblemDetails =>
    problemDetailsSchema.parse(response.body);
  const settingsNow = async () =>
    adminSettingsResponseSchema.parse((await call('get', '/api/admin/settings').expect(200)).body);
  const patchSettings = (body: object) => call('patch', '/api/admin/settings').send(body);
  const resetSettings = async () => {
    vi.useRealTimers();
    await patchSettings(SETTING_DEFAULTS).expect(200);
    // The worker is another instance: write through it, so its own cache is dropped too.
    for (const key of SETTING_KEYS) {
      await workerSettings.update(key, SETTING_DEFAULTS[key], { type: 'system' });
    }
  };

  const recipient = () => `to-${randomUUID()}@example.com`;
  const row = async (id: string) =>
    (await shop.query('select * from email_outbox where id = $1', [id]))[0];
  const waitForStatus = (id: string, status: string) =>
    waitFor(async () => ((await row(id)).status === status ? status : undefined), {
      what: `outbox row ${id} to be ${status}`,
    });
  const send = async (to: string, variables: Record<string, string> = { name: 'Ada' }) => {
    const entry = await transactions.run(() => outbox.enqueue({ type: 'test', to, variables }));
    await relay.run();
    return entry;
  };
  const failedList = async (query: Record<string, string | number> = {}) =>
    adminEmailListResponseSchema.parse(
      (await call('get', '/api/admin/emails').query(query).expect(200)).body,
    );
  const auditRows = (type: 'setting' | 'email_template' | 'email', id: string) =>
    audit.listForTarget({ type, id });

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp();
    worker = await createWorkerTestApp({
      customize: (builder) =>
        builder.overrideProvider(EMAIL_JOB_OPTIONS).useValue(FAST_JOB_OPTIONS),
    });
    shop = createShopHarness(api);
    workerSettings = worker.get(SettingsService);
    outbox = api.get(OutboxService);
    transactions = api.get(TransactionRunner);
    relay = worker.get(OutboxRelayService);
    audit = api.get(AuditService);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  afterEach(async () => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('failed emails', () => {
    it('lists failed outbox rows with their last error, even after a Redis flush, and Retry sends them once SMTP works', async () => {
      await workerSettings.update('emailFailureRate', 1, { type: 'system' });
      const to = recipient();
      const entry = await send(to);
      await waitForStatus(entry.id, 'failed');

      // The list is read from Postgres: wipe everything Redis holds and it is still there.
      await api.get(QueuesService).get('email').obliterate({ force: true });
      const flush = await import('ioredis');
      const redis = new flush.Redis(environment.redisUrl);
      await redis.flushdb();
      await redis.quit();

      const page = await failedList({ limit: 100 });
      const listed = page.items.find((email) => email.id === entry.id);
      expect(listed).toMatchObject({
        type: 'test',
        to,
        attempts: FAST_JOB_OPTIONS.attempts,
        lastError: expect.stringContaining('Simulated email failure'),
      });
      expect(listed?.failedAt).not.toBeNull();
      // Only failed rows are listed, whatever else is in the outbox.
      const statuses = await shop.query(
        `select status from email_outbox where id = any($1::uuid[])`,
        [page.items.map((email) => email.id)],
      );
      expect(statuses.every((r: { status: string }) => r.status === 'failed')).toBe(true);

      // Retry: back to pending at once...
      const retried = await call('post', `/api/admin/emails/${entry.id}/retry`)
        .send({})
        .expect(200);
      expect(retried.body.email).toEqual({ id: entry.id, status: 'pending' });
      expect((await row(entry.id)).status).toBe('pending');
      expect((await failedList({ limit: 100 })).items.some((email) => email.id === entry.id)).toBe(
        false,
      );

      // ...and sent once SMTP works again.
      await workerSettings.update('emailFailureRate', 0, { type: 'system' });
      await relay.run();
      await waitForStatus(entry.id, 'sent');
      expect(await mailpit.waitForMessages(to)).toHaveLength(1);

      const events = await auditRows('email', entry.id);
      expect(events.map((event) => event.action)).toEqual([
        'notification.email_failed',
        'notification.email_retried',
        'notification.email_sent',
      ]);
      expect(events[1]?.actor).toEqual({ type: 'admin', id: adminId });
      expect(events[1]?.metadata?.changes).toEqual({
        status: { from: 'failed', to: 'pending' },
        attempts: { from: FAST_JOB_OPTIONS.attempts, to: 0 },
      });
    });

    it('answers 409 for a row that is not failed, and 404 for an unknown or malformed ID', async () => {
      const entry = await send(recipient());
      await waitForStatus(entry.id, 'sent');
      const conflict = await call('post', `/api/admin/emails/${entry.id}/retry`)
        .send({})
        .expect(409);
      expect(problem(conflict).detail).toContain('Only failed emails can be retried');
      await call('post', `/api/admin/emails/${randomUUID()}/retry`).send({}).expect(404);
      await call('post', '/api/admin/emails/nope/retry').send({}).expect(404);
    });

    it('filters by type, sorts and pages by cursor', async () => {
      await workerSettings.update('emailFailureRate', 1, { type: 'system' });
      const ids: string[] = [];
      for (let i = 0; i < 3; i += 1) {
        const entry = await send(recipient());
        await waitForStatus(entry.id, 'failed');
        ids.push(entry.id);
      }
      await workerSettings.update('emailFailureRate', 0, { type: 'system' });

      const all = await failedList({ limit: 100, sort: 'failedAt', dir: 'desc' });
      expect(all.items.length).toBeGreaterThanOrEqual(3);
      const times = all.items.map((email) => Date.parse(email.failedAt ?? ''));
      expect(times).toEqual([...times].sort((a, b) => b - a));

      const first = await failedList({ limit: 2 });
      const second = await failedList({ limit: 2, cursor: first.nextCursor ?? '' });
      expect(first.items.map((e) => e.id)).toEqual(all.items.slice(0, 2).map((e) => e.id));
      expect(second.items.map((e) => e.id)).toEqual(all.items.slice(2, 4).map((e) => e.id));

      expect((await failedList({ type: 'magic_link' })).items).toEqual([]);
      expect((await failedList({ type: 'test', limit: 100 })).items).toHaveLength(all.items.length);
      await call('get', '/api/admin/emails').query({ type: 'nope' }).expect(400);
      await call('get', '/api/admin/emails').query({ sort: 'to' }).expect(400);
    });

    it('retries every failed email of a type at once, audits each, and leaves other types and deleted recipients alone', async () => {
      await workerSettings.update('emailFailureRate', 1, { type: 'system' });
      const ids: string[] = [];
      for (let i = 0; i < 2; i += 1) {
        const entry = await send(recipient());
        await waitForStatus(entry.id, 'failed');
        ids.push(entry.id);
      }
      await workerSettings.update('emailFailureRate', 0, { type: 'system' });
      // A failed row whose recipient is the placeholder of a deleted account cannot be delivered.
      const deleted = await transactions.run(() =>
        outbox.enqueue({
          type: 'test',
          to: `deleted-${randomUUID()}@deleted.invalid`,
          variables: { name: 'Ada' },
        }),
      );
      await shop.query(
        `update email_outbox set status = 'failed', failed_at = now() where id = $1`,
        [deleted.id],
      );
      const failedBefore = (await failedList({ type: 'test', limit: 100 })).items.length;
      expect(failedBefore).toBeGreaterThanOrEqual(ids.length);

      const other = await call('post', '/api/admin/emails/retry-all')
        .send({ type: 'magic_link' })
        .expect(200);
      expect(other.body).toEqual({ retried: 0, remaining: 0 });
      await call('post', '/api/admin/emails/retry-all').send({ type: 'nope' }).expect(400);

      const done = await call('post', '/api/admin/emails/retry-all')
        .send({ type: 'test' })
        .expect(200);
      expect(done.body).toEqual({ retried: failedBefore - 1, remaining: 0 });
      expect((await row(ids[0] ?? '')).status).toBe('pending');
      expect((await row(deleted.id)).status).toBe('failed');

      const events = await auditRows('email', ids[0] ?? '');
      const retried = events.find((event) => event.action === 'notification.email_retried');
      expect(retried?.actor).toEqual({ type: 'admin', id: adminId });
      expect(retried?.metadata).toMatchObject({
        bulk: true,
        changes: { status: { from: 'failed', to: 'pending' } },
      });

      await relay.run();
      await waitForStatus(ids[0] ?? '', 'sent');
      // Nothing left to take: a second click is a harmless no-op.
      expect((await call('post', '/api/admin/emails/retry-all').send({}).expect(200)).body).toEqual(
        {
          retried: 0,
          remaining: 0,
        },
      );
    });
  });

  describe('settings', () => {
    afterEach(resetSettings);

    it('lists every setting with its value', async () => {
      const { settings, entries } = await settingsNow();
      expect(settings).toEqual(SETTING_DEFAULTS);
      expect(entries.map((entry) => entry.key).sort()).toEqual(
        Object.keys(SETTING_DEFAULTS).sort(),
      );
    });

    it('edits every setting of the Admin settings table within its bounds, and audits each change with before and after', async () => {
      const changes = {
        orderExpiryMinutes: 25,
        refundWindowDays: 14,
        vatRates: { GB: 5, IE: 12.5 },
        maxQuantityPerLine: 10,
        emailFailureRate: 0.25,
        supportEmail: 'help@shop.example',
      };
      const response = adminSettingsResponseSchema.parse(
        (await patchSettings(changes).expect(200)).body,
      );
      expect(response.settings).toEqual(changes);
      expect((await settingsNow()).settings).toEqual(changes);
      expect(
        response.entries.every((entry) => entry.updatedBy === adminId && entry.updatedAt !== null),
      ).toBe(true);

      for (const [key, value] of Object.entries(changes)) {
        const rows = (await auditRows('setting', key)).filter(
          (row) => row.actor.id === adminId && row.actor.type === 'admin',
        );
        expect(rows, key).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          action: 'system.setting_updated',
          category: 'system',
          metadata: {
            changes: {
              [key]: { from: SETTING_DEFAULTS[key as keyof typeof SETTING_DEFAULTS], to: value },
            },
          },
        });
      }
    });

    it('accepts the edges of every bound', async () => {
      const edges = [
        { orderExpiryMinutes: SETTING_BOUNDS['orderExpiryMinutes'].min },
        { orderExpiryMinutes: SETTING_BOUNDS['orderExpiryMinutes'].max },
        { refundWindowDays: SETTING_BOUNDS['refundWindowDays'].max },
        { vatRates: { GB: 0, IE: 100 } },
        { maxQuantityPerLine: SETTING_BOUNDS['maxQuantityPerLine'].max },
        { emailFailureRate: 1 },
        { supportEmail: `${'a'.repeat(64)}@${'b'.repeat(63)}.example` },
      ];
      for (const body of edges) await patchSettings(body).expect(200);
    });

    it.each([
      ['orderExpiryMinutes', { orderExpiryMinutes: 0 }, 'orderExpiryMinutes'],
      ['orderExpiryMinutes', { orderExpiryMinutes: 61 }, 'orderExpiryMinutes'],
      ['orderExpiryMinutes', { orderExpiryMinutes: 1.5 }, 'orderExpiryMinutes'],
      ['refundWindowDays', { refundWindowDays: 366 }, 'refundWindowDays'],
      ['maxQuantityPerLine', { maxQuantityPerLine: 1000 }, 'maxQuantityPerLine'],
      ['emailFailureRate', { emailFailureRate: 1.1 }, 'emailFailureRate'],
      ['supportEmail not an address', { supportEmail: 'support' }, 'supportEmail'],
      ['supportEmail blank', { supportEmail: '   ' }, 'supportEmail'],
      ['supportEmail with a space', { supportEmail: 'sup port@x.example' }, 'supportEmail'],
      [
        'supportEmail with a header break',
        { supportEmail: 'a@x.example\r\nBcc: b@x.example' },
        'supportEmail',
      ],
      [
        'supportEmail with a display name',
        { supportEmail: 'Support <support@x.example>' },
        'supportEmail',
      ],
      ['supportEmail too long', { supportEmail: `${'a'.repeat(250)}@x.example` }, 'supportEmail'],
      ['vatRates GB', { vatRates: { GB: 101, IE: 23 } }, 'vatRates.GB'],
      ['vatRates IE', { vatRates: { GB: 20, IE: -1 } }, 'vatRates.IE'],
      ['vatRates decimals', { vatRates: { GB: 20.123, IE: 23 } }, 'vatRates.GB'],
    ])(
      'rejects an out of bounds %s with that field error and changes nothing',
      async (_name, body, path) => {
        const before = await settingsNow();
        const response = await patchSettings(body).expect(400);
        const details = problem(response);
        expect(details.code).toBe('VALIDATION_FAILED');
        expect(details.errors?.map((error) => error.path)).toContain(path);
        expect(await settingsNow()).toEqual(before);
      },
    );

    it('is all or nothing: a bad value next to a good one changes neither, and an empty or unknown body is refused', async () => {
      const before = await settingsNow();
      const response = await patchSettings({ refundWindowDays: 7, maxQuantityPerLine: 0 }).expect(
        400,
      );
      expect(problem(response).errors?.map((e) => e.path)).toEqual(['maxQuantityPerLine']);
      expect(await settingsNow()).toEqual(before);
      await patchSettings({}).expect(400);
      await patchSettings({ somethingElse: 1 }).expect(400);
      await patchSettings({ orderExpiryMinutes: '10' }).expect(400);
    });

    it('lists every bad field in one answer', async () => {
      const response = await patchSettings({ orderExpiryMinutes: 99, emailFailureRate: 7 }).expect(
        400,
      );
      expect(
        problem(response)
          .errors?.map((e) => e.path)
          .sort(),
      ).toEqual(['emailFailureRate', 'orderExpiryMinutes']);
    });

    it('writes no audit row for a setting whose value did not change', async () => {
      const before = (await auditRows('setting', 'refundWindowDays')).length;
      await patchSettings({ refundWindowDays: SETTING_DEFAULTS.refundWindowDays }).expect(200);
      expect((await auditRows('setting', 'refundWindowDays')).length).toBe(before);
    });

    it('rolls the settings and their audit rows back together', async () => {
      const before = (await auditRows('setting', 'refundWindowDays')).length;
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      try {
        await patchSettings({ refundWindowDays: 9 }).expect(500);
      } finally {
        spy.mockRestore();
      }
      expect((await settingsNow()).settings.refundWindowDays).toBe(
        SETTING_DEFAULTS.refundWindowDays,
      );
      expect((await auditRows('setting', 'refundWindowDays')).length).toBe(before);
    });

    describe('frozen onto each order: orderExpiryMinutes and vatRates affect new orders only', () => {
      const orderRow = async (id: string) =>
        (
          await shop.query(
            `select vat_rate_percent::float v, vat_minor::int vat_minor, total_minor::int total_minor,
               extract(epoch from (expires_at - created_at))::int expiry_seconds from orders where id = $1`,
            [id],
          )
        )[0] as { v: number; vat_minor: number; total_minor: number; expiry_seconds: number };

      it('an order keeps the expiry it was created with, a new order gets the new one', async () => {
        const customer = await shop.newCustomer();
        const product = await shop.newProduct({ inStock: 20 });
        const before = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
        await patchSettings({ orderExpiryMinutes: 25 }).expect(200);
        const after = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);

        expect((await orderRow(before.order.id)).expiry_seconds).toBe(10 * 60);
        expect((await orderRow(after.order.id)).expiry_seconds).toBe(25 * 60);
        // Still true when the older order is read again, by the customer and by the admin.
        const stillOld = await call('get', `/api/admin/orders/${before.order.id}`).expect(200);
        const created = Date.parse(stillOld.body.order.createdAt);
        const held = Date.parse(stillOld.body.order.expiresAt) - created;
        expect(held).toBeGreaterThanOrEqual(10 * 60_000);
        expect(held).toBeLessThan(10 * 60_000 + 5_000);
      });

      it('an order keeps its VAT rate and totals, a new order is priced with the new rate', async () => {
        const customer = await shop.newCustomer('GB');
        const product = await shop.newProduct({ priceList: { gbpMinor: 10000 }, inStock: 20 });
        const before = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
        expect(await orderRow(before.order.id)).toMatchObject({
          v: 20,
          vat_minor: 2000,
          total_minor: 12000,
        });

        await patchSettings({ vatRates: { GB: 5, IE: 23 } }).expect(200);
        const after = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
        expect(await orderRow(after.order.id)).toMatchObject({
          v: 5,
          vat_minor: 500,
          total_minor: 10500,
        });
        // The first order is untouched.
        expect(await orderRow(before.order.id)).toMatchObject({
          v: 20,
          vat_minor: 2000,
          total_minor: 12000,
        });
        const detail = await call('get', `/api/admin/orders/${before.order.id}`).expect(200);
        expect(detail.body.order).toMatchObject({
          vatRatePercent: 20,
          vatMinor: 2000,
          totalMinor: 12000,
        });
      });
    });

    describe('live: every other setting applies the next time it is checked', () => {
      it('maxQuantityPerLine applies to the next quote', async () => {
        const customer = await shop.newCustomer();
        const product = await shop.newProduct({ inStock: 50 });
        const quote = (quantity: number) =>
          shop
            .http()
            .post('/api/orders/quote')
            .set('X-Forwarded-For', shop.freshIp())
            .send({ email: customer.email, items: [{ productId: product.id, quantity }] });
        quoteSchema.parse((await quote(5).expect(200)).body);
        await patchSettings({ maxQuantityPerLine: 3 }).expect(200);
        await quote(5).expect(400);
        quoteSchema.parse((await quote(3).expect(200)).body);
        await patchSettings({ maxQuantityPerLine: 99 }).expect(200);
        quoteSchema.parse((await quote(5).expect(200)).body);
      });

      it('refundWindowDays applies to the next refund request, and changes no existing refund', async () => {
        const customer = await shop.newCustomer();
        const product = await shop.newProduct({ inStock: 10 });
        const placed = await shop.placeOrder(customer, [{ productId: product.id, quantity: 1 }]);
        await shop.payWithToken(placed).expect(200);
        await shop.query(`update orders set paid_at = now() - interval '10 days' where id = $1`, [
          placed.order.id,
        ]);
        const cookie = await shop.sessionCookie('customer', customer.id);
        const ask = () =>
          shop
            .http()
            .post(`/api/orders/${placed.order.id}/refund`)
            .set('Cookie', cookie)
            .set('X-Forwarded-For', shop.freshIp())
            .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
            .send({});
        await patchSettings({ refundWindowDays: 5 }).expect(200);
        expect(problem(await ask().expect(409)).code).toBe('REFUND_WINDOW_CLOSED');
        await patchSettings({ refundWindowDays: 30 }).expect(200);
        await ask().expect(201);
        // Narrowing the window later does not touch a refund that was already asked for.
        await patchSettings({ refundWindowDays: 1 }).expect(200);
        expect(
          (await shop.query(`select status from refunds where order_id = $1`, [placed.order.id]))[0]
            .status,
        ).toBe('requested');
      });

      it('emailFailureRate is picked up by the worker the next time it reads its settings, with no restart', async () => {
        expect(await workerSettings.get('emailFailureRate')).toBe(0);
        await patchSettings({ emailFailureRate: 1 }).expect(200);
        // The worker is another instance with its own 5 second cache; only the clock is faked.
        vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
        vi.setSystemTime(Date.now() + 15_000);
        expect(await workerSettings.get('emailFailureRate')).toBe(1);
      });
    });
  });

  describe('email templates', () => {
    const list = async () =>
      adminTemplateListResponseSchema.parse(
        (await call('get', '/api/admin/templates').expect(200)).body,
      ).templates;
    const save = (type: string, body: object) =>
      call('put', `/api/admin/templates/${type}`).send(body);
    const preview = async (type: string, body: object) =>
      templatePreviewResponseSchema.parse(
        (await call('post', `/api/admin/templates/${type}/preview`).send(body).expect(200)).body,
      );
    const reset = (type: string) => call('post', `/api/admin/templates/${type}/reset`).send({});

    afterEach(async () => {
      for (const type of EMAIL_TYPES) await reset(type);
    });

    it('lists each email type with its subject, Markdown body, allowed variables and defaults', async () => {
      const templates = await list();
      expect(templates.map((template) => template.type)).toEqual([...EMAIL_TYPES]);
      for (const template of templates) {
        const definition = EMAIL_TEMPLATE_DEFINITIONS[template.type];
        expect(template.variables.map((variable) => variable.name)).toEqual(
          definition.variables.map((variable) => variable.name),
        );
        expect(template.variables.filter((v) => v.required).length).toBe(
          definition.variables.filter((v) => v.required).length,
        );
        expect(template.defaultSubject).toBe(definition.defaultSubject);
        expect(template.defaultBodyMarkdown).toBe(definition.defaultBodyMarkdown);
        expect(template.isCustomized).toBe(false);
        expect(template.subject.length).toBeGreaterThan(0);
      }
    });

    it('saves a template and audits the change with before and after, by the admin', async () => {
      const type = 'refund_completed';
      const original = (await list()).find((template) => template.type === type)!;
      const subject = 'Money back for {{orderId}}';
      const bodyMarkdown = 'Hi {{name}}, **{{amount}}** is on its way for {{orderId}}.';
      const saved = adminTemplateResponseSchema.parse(
        (await save(type, { subject, bodyMarkdown }).expect(200)).body,
      ).template;
      expect(saved).toMatchObject({
        subject,
        bodyMarkdown,
        isCustomized: true,
        updatedBy: adminId,
      });

      const rows = (await auditRows('email_template', type)).filter(
        (row) => row.action === 'notification.template_updated',
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        category: 'notification',
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            subject: { from: original.subject, to: subject },
            bodyMarkdown: { from: original.bodyMarkdown, to: bodyMarkdown },
          },
        },
      });
      expect((await list()).find((template) => template.type === type)).toMatchObject({
        subject,
        bodyMarkdown,
      });
    });

    it('the next email of that type uses the saved wording', async () => {
      await save('test', {
        subject: 'Edited subject for {{name}}',
        bodyMarkdown: 'Edited body for {{name}}.',
      }).expect(200);
      const to = recipient();
      const entry = await send(to, { name: 'Grace' });
      await waitForStatus(entry.id, 'sent');
      const [message] = await mailpit.waitForMessages(to);
      expect(message?.Subject).toBe('Edited subject for Grace');
    });

    it.each([
      [
        'an undeclared variable in the body',
        { subject: 'Hi {{name}}', bodyMarkdown: 'Hello {{name}} {{ssn}}' },
        'bodyMarkdown',
        'Unknown variable {{ssn}}',
      ],
      [
        'an undeclared variable in the subject',
        { subject: 'Hi {{password}}', bodyMarkdown: 'Hello {{name}}' },
        'subject',
        'Unknown variable {{password}}',
      ],
      [
        'a dropped required variable',
        { subject: 'Hi', bodyMarkdown: 'Hello there' },
        'bodyMarkdown',
        'Required variable {{name}} is missing',
      ],
      [
        'a multi line subject',
        { subject: 'Hi\n{{name}}', bodyMarkdown: 'Hello {{name}}' },
        'subject',
        'one line',
      ],
      ['an empty body', { subject: 'Hi', bodyMarkdown: '   ' }, 'bodyMarkdown', ''],
    ])('rejects %s and saves nothing', async (_name, body, path, message) => {
      const before = (await list()).find((template) => template.type === 'test')!;
      const saves = async () =>
        (await auditRows('email_template', 'test')).filter(
          (row) => row.action === 'notification.template_updated',
        ).length;
      const savesBefore = await saves();
      const response = await save('test', body).expect(400);
      const details = problem(response);
      expect(
        details.errors?.some((error) => error.path === path && error.message.includes(message)),
      ).toBe(true);
      expect((await list()).find((template) => template.type === 'test')).toEqual(before);
      expect(await saves()).toBe(savesBefore);
    });

    it('rejects a template of every type that uses a variable only another type declares', async () => {
      // `reason` belongs to refund_rejected.
      for (const type of EMAIL_TYPES.filter((t) => t !== 'refund_rejected')) {
        const required = EMAIL_TEMPLATE_DEFINITIONS[type].variables
          .filter((v) => v.required)
          .map((v) => `{{${v.name}}}`);
        const response = await save(type, {
          subject: 'S',
          bodyMarkdown: `${required.join(' ')} {{reason}}`,
        }).expect(400);
        expect(problem(response).errors?.[0]?.message).toContain('Unknown variable {{reason}}');
      }
    });

    it('answers 404 for an unknown email type', async () => {
      await save('newsletter', { subject: 'S', bodyMarkdown: '{{name}}' }).expect(404);
      await reset('newsletter').expect(404);
      await call('post', '/api/admin/templates/newsletter/preview')
        .send({ subject: 'x', bodyMarkdown: 'y' })
        .expect(404);
    });

    it('previews the edited text with sample data, without saving it', async () => {
      const type = 'order_confirmation';
      const sample = EMAIL_SAMPLE_VARIABLES[type];
      const result = await preview(type, {
        subject: 'Order {{orderId}} for {{name}}',
        bodyMarkdown: 'Total **{{total}}**\n\n{{lines}}',
      });
      expect(result.subject).toBe(`Order ${sample['orderId']} for ${sample['name']}`);
      expect(result.bodyHtml).toContain('£248.40</strong>');
      expect(result.bodyText).toContain('£248.40');
      expect(result.sample).toEqual(sample);
      expect((await list()).find((template) => template.type === type)?.isCustomized).toBe(false);
    });

    it('uses the same renderer as sending: the preview of the saved text equals the email that was stored for sending', async () => {
      const type = 'test';
      const body = {
        subject: 'Hello {{name}}',
        bodyMarkdown: 'Dear **{{name}}**,\n\n- one\n- two\n\n[link](https://example.com)',
      };
      await save(type, body).expect(200);
      const rendered = await preview(type, body);
      const entry = await send(recipient(), EMAIL_SAMPLE_VARIABLES[type]);
      await waitForStatus(entry.id, 'sent');
      const stored = await row(entry.id);
      expect(stored.subject).toBe(rendered.subject);
      expect(stored.body_html).toBe(rendered.bodyHtml);
      expect(stored.body_html).toMatch(/^<!doctype html>[\s\S]*Sent by Fena Test Task/);
      expect(stored.body_text).toBe(rendered.bodyText);
    });

    it('sanitises the preview: raw HTML, scripts and javascript links never come back as markup', async () => {
      const result = await preview('test', {
        subject: 'Hi {{name}}',
        bodyMarkdown:
          '{{name}}\n\n<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[click](javascript:alert(1))\n\n<b onclick="x()">bold</b>',
      });
      // Raw HTML is shown as text (escaped), never as a tag, and the link with a script address is no link.
      expect(result.bodyHtml).not.toMatch(/<(script|img|b)[\s>]/i);
      expect(result.bodyHtml).not.toMatch(/href="\s*javascript:/i);
      expect(result.bodyHtml).toContain('&lt;script&gt;');
    });

    it('escapes the values it substitutes, so a value can never become markup', async () => {
      const result = await preview('test', {
        subject: '{{name}}',
        bodyMarkdown: '{{name}} and {{name}}',
      });
      expect(result.bodyHtml).not.toContain('<script');
      // A sample value is plain text: it is shown as text, with no markup of its own.
      expect(result.bodyHtml).toContain('Ada Example');
    });

    it('shows what is wrong with the text being edited, live', async () => {
      const result = await preview('refund_rejected', {
        subject: 'Hi',
        bodyMarkdown: 'Hello {{nope}}',
      });
      const messages = result.issues.map((issue) => issue.message);
      expect(messages).toContain('Unknown variable {{nope}} for refund_rejected emails.');
      expect(messages).toContain('Required variable {{name}} is missing.');
      expect(messages).toContain('Required variable {{reason}} is missing.');
      expect(result.issues.every((issue) => ['subject', 'bodyMarkdown'].includes(issue.path))).toBe(
        true,
      );
      // A half typed template still renders: an unknown variable is replaced by nothing.
      expect(result.bodyHtml).toContain('Hello');
      await call('post', '/api/admin/templates/test/preview')
        .send({ subject: 'x'.repeat(201), bodyMarkdown: 'y' })
        .expect(400);
    });

    it('resets to the default and audits it with before and after', async () => {
      const type = 'refund_rejected';
      const definition = EMAIL_TEMPLATE_DEFINITIONS[type];
      await save(type, {
        subject: 'Custom {{orderId}}',
        bodyMarkdown: 'Custom {{name}} {{orderId}} {{reason}}',
      }).expect(200);
      const reply = adminTemplateResponseSchema.parse(
        (await reset(type).expect(200)).body,
      ).template;
      expect(reply).toMatchObject({
        subject: definition.defaultSubject,
        bodyMarkdown: definition.defaultBodyMarkdown,
        isCustomized: false,
      });
      const rows = (await auditRows('email_template', type)).filter(
        (row) => row.action === 'notification.template_reset',
      );
      expect(rows.at(-1)).toMatchObject({
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            subject: { from: 'Custom {{orderId}}', to: definition.defaultSubject },
            bodyMarkdown: {
              from: 'Custom {{name}} {{orderId}} {{reason}}',
              to: definition.defaultBodyMarkdown,
            },
          },
        },
      });
    });
  });
});
