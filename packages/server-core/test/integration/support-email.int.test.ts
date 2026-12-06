import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  EMAIL_TEMPLATE_DEFINITIONS,
  SETTING_DEFAULTS,
  adminSettingsResponseSchema,
  problemDetailsSchema,
  publicConfigSchema,
  templatePreviewResponseSchema,
  type EmailType,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { createShopHarness, type ShopHarness } from '../helpers/shop';
import { seedAdminAccounts } from '../../src/modules/admin-accounts';
import { AuditService } from '../../src/modules/audit';
import { createDatabase, TransactionRunner } from '../../src/infrastructure/database';
import {
  EmailDeliveryService,
  OutboxRelayService,
  OutboxService,
  seedEmailTemplates,
} from '../../src/modules/notifications';
import { SettingsService, seedSettings } from '../../src/modules/settings';

describe('the support email setting', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let shop: ShopHarness;
  let mailpit: MailpitClient;
  let adminCookie: string;
  let adminId: string;
  let outbox: OutboxService;
  let transactions: TransactionRunner;
  let relay: OutboxRelayService;
  let apiSettings: SettingsService;
  let workerSettings: SettingsService;
  let audit: AuditService;

  const admin = (verb: 'get' | 'post' | 'patch', path: string) =>
    shop.asAdmin(adminCookie)(verb, path);
  const setSupport = (supportEmail: string) =>
    admin('patch', '/api/admin/settings').send({ supportEmail });
  const publicConfig = async () =>
    publicConfigSchema.parse((await shop.http().get('/api/config').expect(200)).body);
  /** The worker is another instance with its own cache, so a test writes through it too. */
  const useSupport = async (address: string) => {
    await setSupport(address).expect(200);
    await workerSettings.update('supportEmail', address, { type: 'system' });
  };
  const recipient = () => `to-${randomUUID()}@example.com`;
  const row = async (id: string) =>
    (await shop.query('select * from email_outbox where id = $1', [id]))[0];
  const sendEmail = async (type: EmailType, variables: Record<string, string>) => {
    const to = recipient();
    const entry = await transactions.run(() => outbox.enqueue({ type, to, variables }));
    await relay.run();
    const [message] = await mailpit.waitForMessages(to);
    return { entry, to, message: await mailpit.message(message?.ID ?? '') };
  };

  beforeAll(async () => {
    environment = await createTestEnvironment({ TRUST_PROXY: 'true' });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp();
    worker = await createWorkerTestApp();
    shop = createShopHarness(api);
    outbox = api.get(OutboxService);
    transactions = api.get(TransactionRunner);
    relay = worker.get(OutboxRelayService);
    apiSettings = api.get(SettingsService);
    workerSettings = worker.get(SettingsService);
    audit = api.get(AuditService);
    const db = createDatabase(shop.database.pool);
    await seedSettings(db);
    await seedEmailTemplates(db);
    await seedAdminAccounts(db);
    ({ id: adminId, cookie: adminCookie } = await shop.adminSession());
  });

  beforeEach(() => useSupport(SETTING_DEFAULTS.supportEmail));

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('the setting', () => {
    it('is seeded with the documented address and listed with the other settings', async () => {
      expect(SETTING_DEFAULTS.supportEmail).toBe('support@fena-test-task.example');
      const { settings } = adminSettingsResponseSchema.parse(
        (await admin('get', '/api/admin/settings').expect(200)).body,
      );
      expect(settings.supportEmail).toBe('support@fena-test-task.example');
    });

    it('trims the address, stores it and audits the change with before and after', async () => {
      const before = (await audit.listForTarget({ type: 'setting', id: 'supportEmail' })).length;
      await setSupport('  Help@Shop.example  ').expect(200);
      expect((await apiSettings.getAll()).supportEmail).toBe('Help@Shop.example');
      const rows = await audit.listForTarget({ type: 'setting', id: 'supportEmail' });
      expect(rows).toHaveLength(before + 1);
      expect(rows.at(-1)).toMatchObject({
        action: 'system.setting_updated',
        actor: { type: 'admin', id: adminId },
        metadata: {
          changes: {
            supportEmail: { from: SETTING_DEFAULTS.supportEmail, to: 'Help@Shop.example' },
          },
        },
      });
    });

    it.each([
      ['no @', 'support'],
      ['empty', ''],
      ['a space inside', 'sup port@shop.example'],
      ['a header break', 'a@shop.example\r\nBcc: b@shop.example'],
      ['a display name', 'Support <support@shop.example>'],
    ])('refuses an address with %s, names the field and changes nothing', async (_name, value) => {
      const response = await setSupport(value).expect(400);
      const details = problemDetailsSchema.parse(response.body);
      expect(details.code).toBe('VALIDATION_FAILED');
      expect(details.errors?.map((error) => error.path)).toContain('supportEmail');
      expect((await apiSettings.getAll()).supportEmail).toBe(SETTING_DEFAULTS.supportEmail);
    });

    it('is refused to a visitor and a customer, like every admin write', async () => {
      await shop
        .http()
        .patch('/api/admin/settings')
        .send({ supportEmail: 'x@y.example' })
        .expect(401);
      const customer = await shop.newCustomer();
      await shop
        .http()
        .patch('/api/admin/settings')
        .set('Cookie', await shop.sessionCookie('customer', customer.id))
        .send({ supportEmail: 'x@y.example' })
        .expect(403);
    });
  });

  describe('the public read', () => {
    it('answers a visitor with the address and nothing else', async () => {
      const response = await shop.http().get('/api/config').expect(200);
      expect(response.body).toEqual({ supportEmail: SETTING_DEFAULTS.supportEmail });
      expect(response.headers['cache-control']).toBe('no-cache');
    });

    it('shows a change made by an admin at once', async () => {
      await setSupport('help@shop.example').expect(200);
      expect(await publicConfig()).toEqual({ supportEmail: 'help@shop.example' });
    });
  });

  describe('every email', () => {
    it('is sent with the support address as Reply-To and in the footer', async () => {
      await useSupport('help@shop.example');
      const { message } = await sendEmail('test', { name: 'Ada' });
      expect(message.ReplyTo.map((entry) => entry.Address)).toEqual(['help@shop.example']);
      expect(message.HTML).toContain('href="mailto:help@shop.example"');
      expect(message.HTML).toContain('Need help? Email');
      expect(message.Text).toContain('Need help? Email help@shop.example');
    });

    it('stores the rendering on the row with the address of the first attempt', async () => {
      await useSupport('first@shop.example');
      const { entry } = await sendEmail('test', { name: 'Ada' });
      expect((await row(entry.id)).body_html).toContain('mailto:first@shop.example');
    });

    it('keeps the stored footer on a retry while Reply-To follows the current address', async () => {
      await useSupport('first@shop.example');
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );
      await shop.query("update email_outbox set status = 'queued' where id = $1", [entry.id]);
      const delivery = worker.get(EmailDeliveryService);

      await workerSettings.update('emailFailureRate', 1, { type: 'system' });
      await expect(delivery.deliver(entry.id)).rejects.toThrow('Simulated email failure');
      await workerSettings.update('emailFailureRate', 0, { type: 'system' });
      await useSupport('second@shop.example');
      await expect(delivery.deliver(entry.id)).resolves.toBe('sent');

      const [summary] = await mailpit.waitForMessages(to);
      const message = await mailpit.message(summary?.ID ?? '');
      expect(message.ReplyTo.map((reply) => reply.Address)).toEqual(['second@shop.example']);
      expect(message.HTML).toContain('mailto:first@shop.example');
      expect(message.HTML).not.toContain('second@shop.example');
      expect(message.Text).toContain('Need help? Email first@shop.example');
    });

    it('names the address in the account_suspended text, from the current setting', async () => {
      await useSupport('help@shop.example');
      const { message } = await sendEmail('account_suspended', { name: 'Ada' });
      expect(message.Text).toContain(
        'Please email help@shop.example if you think this is a mistake.',
      );
      expect(message.Text).not.toContain('contact support');
    });

    it('shows the same footer in the admin preview as in the sent email', async () => {
      await useSupport('help@shop.example');
      const preview = templatePreviewResponseSchema.parse(
        (
          await admin('post', '/api/admin/templates/account_suspended/preview')
            .send({
              subject: EMAIL_TEMPLATE_DEFINITIONS.account_suspended.defaultSubject,
              bodyMarkdown: EMAIL_TEMPLATE_DEFINITIONS.account_suspended.defaultBodyMarkdown,
            })
            .expect(200)
        ).body,
      );
      expect(preview.bodyHtml).toContain('mailto:help@shop.example');
      expect(preview.bodyText).toContain('Please email help@shop.example');
      expect(preview.sample['supportEmail']).toBe('help@shop.example');
    });

    it('waits for nothing: a changed address reaches the next email with no restart', async () => {
      await useSupport('one@shop.example');
      const first = await sendEmail('test', { name: 'Ada' });
      await useSupport('two@shop.example');
      const second = await sendEmail('test', { name: 'Ada' });
      expect(first.message.ReplyTo[0]?.Address).toBe('one@shop.example');
      expect(second.message.ReplyTo[0]?.Address).toBe('two@shop.example');
      await waitFor(
        async () => ((await row(second.entry.id)).status === 'sent' ? true : undefined),
        {
          what: 'the row to be sent',
        },
      );
    });
  });
});
