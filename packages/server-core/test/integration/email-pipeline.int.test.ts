import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  QUEUE_NAMES,
  EMAIL_TEMPLATE_DEFINITIONS,
  EMAIL_TYPES,
  adminEmailListQuerySchema,
} from '@fena-test-task/shared';
import { createApiTestApp, createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { captureLogLines } from '../helpers/log-capture';
import { MailpitClient } from '../helpers/mailpit';
import { AuditService } from '../../src/modules/audit';
import {
  DatabaseService,
  TransactionRunner,
  createDatabase,
} from '../../src/infrastructure/database';
import { ConflictError, NotFoundError, ValidationError } from '../../src/infrastructure/errors';
import { LOG_DESTINATION, RequestContext } from '../../src/infrastructure/logging';
import { QueuesService } from '../../src/infrastructure/queue';
import { SettingsService } from '../../src/modules/settings';
import {
  EMAIL_JOB_OPTIONS,
  EmailDeliveryService,
  EmailTemplatesService,
  MailTransport,
  OutboxRelayService,
  OutboxService,
  seedEmailTemplates,
} from '../../src/modules/notifications';

// Fast retries so a test does not wait for the production backoff (5 s, 10 s, 20 s, 40 s).
const FAST_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 50 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

describe('email pipeline: outbox, relay, queue, retries, dead letter queue', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  let worker: INestApplicationContext;
  let mailpit: MailpitClient;
  let database: DatabaseService;
  let outbox: OutboxService;
  let transactions: TransactionRunner;
  let relay: OutboxRelayService;
  let settings: SettingsService;
  let templates: EmailTemplatesService;
  let audit: AuditService;
  const { destination, lines: logLines } = captureLogLines();
  const extraApps: INestApplicationContext[] = [];

  const recipient = () => `to-${randomUUID()}@example.com`;
  const row = async (id: string) =>
    (await database.pool.query('select * from email_outbox where id = $1', [id])).rows[0];
  const statusOf = async (id: string) => (await row(id)).status as string;
  const waitForStatus = (id: string, status: string) =>
    waitFor(async () => ((await statusOf(id)) === status ? status : undefined), {
      what: `outbox row ${id} to be ${status}`,
    });
  const send = async (to: string, variables: Record<string, string> = { name: 'Ada' }) => {
    const entry = await transactions.run(() => outbox.enqueue({ type: 'test', to, variables }));
    await relay.run();
    return entry;
  };
  const setFailureRate = (rate: number) =>
    settings.update('emailFailureRate', rate, { type: 'admin', id: 'test' });

  beforeAll(async () => {
    environment = await createTestEnvironment({ LOG_LEVEL: 'info' });
    mailpit = new MailpitClient(environment.mailpitUrl);
    api = await createApiTestApp({
      customize: (builder) => builder.overrideProvider(LOG_DESTINATION).useValue(destination),
    });
    worker = await createWorkerTestApp({
      customize: (builder) =>
        builder.overrideProvider(EMAIL_JOB_OPTIONS).useValue(FAST_JOB_OPTIONS),
    });
    database = api.get(DatabaseService);
    outbox = api.get(OutboxService);
    transactions = api.get(TransactionRunner);
    templates = api.get(EmailTemplatesService);
    audit = api.get(AuditService);
    // The worker has its own settings cache, so change settings through the worker's instance.
    settings = worker.get(SettingsService);
    relay = worker.get(OutboxRelayService);
    await seedEmailTemplates(createDatabase(database.pool));
  });

  afterEach(async () => {
    await setFailureRate(0);
    await Promise.all(extraApps.splice(0).map((app) => app.close()));
  });

  afterAll(async () => {
    await worker.close();
    await api.close();
    await environment.cleanup();
  });

  describe('delivery', () => {
    it('turns a committed outbox row into an email in Mailpit, marks it sent and audits it', async () => {
      const to = recipient();
      const entry = await send(to, { name: 'Ada' });

      const [message] = await mailpit.waitForMessages(to);
      expect(message?.Subject).toBe('Test email from Fena Test Task');
      const full = await mailpit.message(message!.ID);
      expect(full.HTML).toContain('Hello Ada');
      // Exactly one delivery: no retry produced a duplicate.
      expect(await mailpit.messagesTo(to)).toHaveLength(1);

      await waitForStatus(entry.id, 'sent');
      const stored = await row(entry.id);
      expect(stored).toMatchObject({ status: 'sent', attempts: 1, last_error: null });
      expect(stored.sent_at).not.toBeNull();
      expect(stored.subject).toBe('Test email from Fena Test Task');

      const events = await audit.listForTarget({ type: 'email', id: entry.id });
      expect(events.map((event) => event.action)).toEqual(['notification.email_sent']);
      // No body, address or token in audit metadata.
      expect(JSON.stringify(events)).not.toContain(to);
    });

    it('sends nothing for a rolled back transaction', async () => {
      const to = recipient();
      await expect(
        transactions.run(async () => {
          await outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } });
          throw new Error('payment failed');
        }),
      ).rejects.toThrow('payment failed');

      await relay.run();
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect(await mailpit.messagesTo(to)).toHaveLength(0);
      const rows = await database.pool.query('select 1 from email_outbox where to_email = $1', [
        to,
      ]);
      expect(rows.rowCount).toBe(0);
    });

    it('retries with backoff, ends in the dead letter queue, and marks the row failed with its error', async () => {
      await setFailureRate(1);
      const to = recipient();
      const entry = await send(to);

      await waitForStatus(entry.id, 'failed');
      const stored = await row(entry.id);
      expect(stored.attempts).toBe(FAST_JOB_OPTIONS.attempts);
      expect(stored.last_error).toContain('Simulated email failure');
      expect(stored.failed_at).not.toBeNull();
      expect(await mailpit.messagesTo(to)).toHaveLength(0);

      const deadLetters = await worker
        .get(QueuesService)
        .get(QUEUE_NAMES.emailDlq)
        .getJobs(['waiting', 'delayed']);
      const mine = deadLetters.filter((job) => job.data.outboxId === entry.id);
      expect(mine).toHaveLength(1);
      expect(mine[0]?.data).toMatchObject({
        attempts: 3,
        error: expect.stringContaining('Simulated'),
      });
      // The dead letter entry carries no email content.
      expect(JSON.stringify(mine[0]?.data)).not.toContain(to);

      // The failed job itself is gone from the main queue, so a retry can add the same row again.
      expect(
        await worker.get(QueuesService).get(QUEUE_NAMES.email).getJob(entry.id),
      ).toBeUndefined();

      const events = await audit.listForTarget({ type: 'email', id: entry.id });
      expect(events.map((event) => [event.action, event.outcome])).toEqual([
        ['notification.email_failed', 'failure'],
      ]);
    });

    it('moves failed back to pending on retry, and ends sent once the rate is back to 0', async () => {
      await setFailureRate(1);
      const to = recipient();
      const entry = await send(to);
      await waitForStatus(entry.id, 'failed');

      const retried = await outbox.retry(entry.id, { type: 'admin', id: 'admin-1' });
      expect(retried.status).toBe('pending');
      expect((await row(entry.id)).attempts).toBe(0);

      await setFailureRate(0);
      await relay.run();
      await waitForStatus(entry.id, 'sent');
      expect(await mailpit.waitForMessages(to)).toHaveLength(1);

      const events = await audit.listForTarget({ type: 'email', id: entry.id });
      expect(events.map((event) => event.action)).toEqual([
        'notification.email_failed',
        'notification.email_retried',
        'notification.email_sent',
      ]);
    });

    it('keeps a recipient address from an SMTP error out of last_error, logs, audit and the dead letter queue', async () => {
      const to = recipient();
      const spy = vi
        .spyOn(worker.get(MailTransport), 'send')
        .mockRejectedValue(
          new Error(
            `Can't send mail - all recipients were rejected: 550 5.1.1 <${to}>: Recipient address rejected`,
          ),
        );
      try {
        const entry = await send(to);
        await waitForStatus(entry.id, 'failed');

        const stored = await row(entry.id);
        expect(stored.last_error).toContain('[email]');
        expect(stored.last_error).toContain('Recipient address rejected');
        expect(stored.last_error).not.toContain(to);

        const events = await audit.listForTarget({ type: 'email', id: entry.id });
        expect(events).toHaveLength(1);
        expect(JSON.stringify(events)).not.toContain(to);

        const deadLetters = await worker
          .get(QueuesService)
          .get(QUEUE_NAMES.emailDlq)
          .getJobs(['waiting', 'delayed']);
        const mine = deadLetters.filter((job) => job.data.outboxId === entry.id);
        expect(mine).toHaveLength(1);
        expect(JSON.stringify(mine[0]?.data)).not.toContain(to);

        // The failure was logged, with the address scrubbed, and no line carries the address.
        expect(logLines.some((line) => String(line['msg']).includes('[email]'))).toBe(true);
        expect(JSON.stringify(logLines)).not.toContain(to);
      } finally {
        spy.mockRestore();
      }
    });

    it('marks a row sent even when the relay requeued it to pending during the send, and sends it once', async () => {
      const to = recipient();
      const transport = worker.get(MailTransport);
      const original = transport.send.bind(transport);
      const spy = vi.spyOn(transport, 'send').mockImplementation(async (email) => {
        // The relay's stuck timeout fires while the SMTP send is still in flight.
        await database.pool.query(
          `update email_outbox set status = 'pending', queued_at = null where id = $1`,
          [email.outboxId],
        );
        await original(email);
      });
      try {
        const entry = await send(to);
        await waitForStatus(entry.id, 'sent');
        await relay.run();
        await new Promise((resolve) => setTimeout(resolve, 1500));
        expect(await mailpit.messagesTo(to)).toHaveLength(1);
        const events = await audit.listForTarget({ type: 'email', id: entry.id });
        expect(events.map((event) => event.action)).toEqual(['notification.email_sent']);
      } finally {
        spy.mockRestore();
      }
    });

    it('refreshes queued_at on each attempt, so the stuck timeout measures inactivity', async () => {
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() - interval '10 minutes' where id = $1`,
        [entry.id],
      );
      await worker.get(EmailDeliveryService).deliver(entry.id);
      const stored = await row(entry.id);
      expect(stored.status).toBe('sent');
      expect(Date.now() - new Date(stored.queued_at).getTime()).toBeLessThan(60_000);
    });

    it('only retries failed rows', async () => {
      const entry = await send(recipient());
      await waitForStatus(entry.id, 'sent');
      await expect(outbox.retry(entry.id, { type: 'admin' })).rejects.toBeInstanceOf(ConflictError);
      await expect(outbox.retry(randomUUID(), { type: 'admin' })).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('never sends a row that is already sent, however it is triggered', async () => {
      const to = recipient();
      const entry = await send(to);
      await waitForStatus(entry.id, 'sent');
      await mailpit.waitForMessages(to);

      // Directly, and through a duplicate job for the same row.
      expect(await worker.get(EmailDeliveryService).deliver(entry.id)).toBe('skipped');
      await worker.get(QueuesService).get(QUEUE_NAMES.email).add('send', { outboxId: entry.id });
      await relay.run();
      await new Promise((resolve) => setTimeout(resolve, 1500));

      expect(await mailpit.messagesTo(to)).toHaveLength(1);
      expect((await row(entry.id)).attempts).toBe(1);
    });

    it('lists failed rows for the admin and exposes their last error', async () => {
      await setFailureRate(1);
      const entry = await send(recipient());
      await waitForStatus(entry.id, 'failed');
      const { items: failed } = await outbox.pageFailed(adminEmailListQuerySchema.parse({}));
      expect(failed.find((item) => item.id === entry.id)).toMatchObject({
        status: 'failed',
        lastError: expect.stringContaining('Simulated'),
      });
    });

    it('lets the repeatable relay job queue pending rows by itself', async () => {
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );
      // No manual relay.run(): the scheduler in the worker does it every few seconds.
      await mailpit.waitForMessages(to, 1, 30_000);
      await waitForStatus(entry.id, 'sent');
    });

    it('carries the request id from the request that wrote the row to the job log lines', async () => {
      const to = recipient();
      const entry = await RequestContext.run('trace-request-0001', () =>
        transactions.run(() => outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } })),
      );
      expect((await row(entry.id)).request_id).toBe('trace-request-0001');

      await relay.run();
      await waitForStatus(entry.id, 'sent');
      const jobLines = logLines.filter(
        (line) =>
          line['requestId'] === 'trace-request-0001' &&
          String(line['msg']).includes(`Email ${entry.id}`),
      );
      expect(jobLines.length).toBeGreaterThan(0);
      const audited = await audit.listForTarget({ type: 'email', id: entry.id });
      expect(audited[0]?.requestId).toBe('trace-request-0001');
    });
  });

  describe('templates and rendering', () => {
    it('seeds a default template for every email type, with its declared variables', async () => {
      const all = await templates.list();
      expect(all.map((template) => template.type)).toEqual([...EMAIL_TYPES]);
      for (const template of all) {
        expect(template.subject.length).toBeGreaterThan(0);
        expect(template.bodyMarkdown.length).toBeGreaterThan(0);
        expect(template.definition.variables.length).toBeGreaterThan(0);
        expect(template.isCustomized).toBe(false);
      }
      const stored = await database.pool.query('select count(*)::int as n from email_templates');
      expect(stored.rows[0].n).toBe(EMAIL_TYPES.length);
    });

    it('escapes every value in the delivered email', async () => {
      const to = recipient();
      const entry = await send(to, { name: '<img src=x onerror=alert(1)> **bold**' });
      await waitForStatus(entry.id, 'sent');
      const [message] = await mailpit.waitForMessages(to);
      const full = await mailpit.message(message!.ID);
      expect(full.HTML).not.toContain('<img');
      expect(full.HTML).not.toContain('<strong>bold');
      expect(full.HTML).toContain('&lt;img');
      expect(full.HTML).toContain('**bold**');
    });

    it('rejects a template that uses an undeclared variable', async () => {
      const result = templates.update(
        'test',
        { subject: 'Hi {{name}}', bodyMarkdown: 'Hello {{name}} {{secret}}' },
        { type: 'admin', id: 'a' },
      );
      await expect(result).rejects.toBeInstanceOf(ValidationError);
      await expect(result).rejects.toMatchObject({
        errors: [{ path: 'bodyMarkdown', message: 'Unknown variable {{secret}} for test emails.' }],
      });
    });

    it('rejects a template that drops a required variable', async () => {
      const result = templates.update(
        'magic_link',
        { subject: 'Login', bodyMarkdown: 'Hello {{name}}, use {{link}}' },
        { type: 'admin', id: 'a' },
      );
      await expect(result).rejects.toMatchObject({
        errors: [
          { path: 'bodyMarkdown', message: 'Required variable {{expiresInMinutes}} is missing.' },
        ],
      });
      // A required variable used only in the subject still counts.
      await expect(
        templates.update(
          'refund_rejected',
          { subject: 'Refund {{orderId}} {{reason}}', bodyMarkdown: 'Hello {{name}}' },
          { type: 'admin', id: 'a' },
        ),
      ).resolves.toMatchObject({ isCustomized: true });
      await templates.reset('refund_rejected', { type: 'admin', id: 'a' });
    });

    it('rejects raw invalid input shapes with field errors', async () => {
      await expect(
        templates.update('test', { subject: 'two\nlines', bodyMarkdown: '' }, { type: 'admin' }),
      ).rejects.toMatchObject({
        errors: expect.arrayContaining([
          expect.objectContaining({ path: 'subject' }),
          expect.objectContaining({ path: 'bodyMarkdown' }),
        ]),
      });
    });

    it('audits a saved template with before and after, and resets to the default', async () => {
      const saved = await templates.update(
        'test',
        { subject: 'Edited for {{name}}', bodyMarkdown: 'New text for {{name}}' },
        { type: 'admin', id: 'admin-9' },
      );
      expect(saved).toMatchObject({
        subject: 'Edited for {{name}}',
        isCustomized: true,
        updatedBy: 'admin-9',
      });
      const events = await audit.listForTarget({ type: 'email_template', id: 'test' });
      expect(events.at(-1)).toMatchObject({
        action: 'notification.template_updated',
        metadata: {
          changes: {
            subject: {
              from: EMAIL_TEMPLATE_DEFINITIONS.test.defaultSubject,
              to: 'Edited for {{name}}',
            },
            bodyMarkdown: { to: 'New text for {{name}}' },
          },
        },
      });

      const reset = await templates.reset('test', { type: 'admin', id: 'admin-9' });
      expect(reset.isCustomized).toBe(false);
      expect(
        (await audit.listForTarget({ type: 'email_template', id: 'test' })).at(-1)?.action,
      ).toBe('notification.template_reset');
    });

    it('renders once on the first attempt and resends exactly that content on a retry', async () => {
      await setFailureRate(1);
      const to = recipient();
      const entry = await send(to, { name: 'Ada' });
      await waitForStatus(entry.id, 'failed');
      const rendered = await row(entry.id);
      expect(rendered.rendered_at).not.toBeNull();
      expect(rendered.subject).toBe('Test email from Fena Test Task');

      // An admin edits the template after the first attempt. This email must not change.
      await templates.update(
        'test',
        { subject: 'Changed subject for {{name}}', bodyMarkdown: 'Changed body for {{name}}' },
        { type: 'admin', id: 'a' },
      );
      await outbox.retry(entry.id, { type: 'admin', id: 'a' });
      await setFailureRate(0);
      await relay.run();
      await waitForStatus(entry.id, 'sent');

      const [message] = await mailpit.waitForMessages(to);
      expect(message?.Subject).toBe('Test email from Fena Test Task');
      expect((await mailpit.message(message!.ID)).HTML).toContain('test email</strong>');
      expect((await row(entry.id)).subject).toBe(rendered.subject);
      expect((await row(entry.id)).body_html).toBe(rendered.body_html);
      expect((await row(entry.id)).body_html).toContain('Fena Test Task</td>');
      expect((await mailpit.message(message!.ID)).HTML).toContain('Fena Test Task');

      // The next email picks up the edit.
      const next = recipient();
      const second = await send(next, { name: 'Ada' });
      await waitForStatus(second.id, 'sent');
      expect((await mailpit.waitForMessages(next))[0]?.Subject).toBe('Changed subject for Ada');
      await templates.reset('test', { type: 'admin', id: 'a' });
    });

    it('never stores a rendering made for an address that was anonymised meanwhile, and sends nothing', async () => {
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada Buyer' } }),
      );
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() where id = $1`,
        [entry.id],
      );
      // The deletion commits after the row was claimed and read, before the rendering is stored.
      const workerTemplates = worker.get(EmailTemplatesService);
      const original = workerTemplates.get.bind(workerTemplates);
      const spy = vi.spyOn(workerTemplates, 'get').mockImplementationOnce(async (type) => {
        await outbox.anonymiseFor(
          { customerId: randomUUID(), orderIds: [], emails: [to] },
          { email: `deleted-${randomUUID()}@deleted.invalid`, name: 'Deleted customer' },
        );
        return original(type);
      });

      expect(await worker.get(EmailDeliveryService).deliver(entry.id)).toBe('skipped');
      spy.mockRestore();

      const stored = await row(entry.id);
      expect(stored.rendered_at).toBeNull();
      expect(stored.subject).toBeNull();
      expect(stored.status).toBe('failed');
      expect(stored.variables.name).toBe('Deleted customer');
      expect(await mailpit.messagesTo(to)).toHaveLength(0);
    });

    it('rejects an email whose variables do not match its type, before anything is written', async () => {
      const before = (await database.pool.query('select count(*)::int as n from email_outbox'))
        .rows[0].n;
      await expect(
        outbox.enqueue({ type: 'test', to: recipient(), variables: {} }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        outbox.enqueue({ type: 'test', to: recipient(), variables: { name: 'x', extra: 'y' } }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        outbox.enqueue({ type: 'test', to: 'not-an-email', variables: { name: 'x' } }),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(
        (await database.pool.query('select count(*)::int as n from email_outbox')).rows[0].n,
      ).toBe(before);
    });
  });

  describe('queues and restarts', () => {
    it('queues again a row stuck in queued past the timeout, so a killed worker loses no email', async () => {
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );
      // The relay marked it queued, then Redis lost the job (worker killed, Redis flushed).
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() - interval '10 minutes' where id = $1`,
        [entry.id],
      );

      const result = await relay.run(60_000);
      expect(result.requeued).toBe(1);
      await waitForStatus(entry.id, 'sent');
      expect(await mailpit.waitForMessages(to)).toHaveLength(1);
    });

    it('does not take a row that waits for its next attempt for a lost one', async () => {
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to: recipient(), variables: { name: 'Ada' } }),
      );
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() - interval '10 minutes' where id = $1`,
        [entry.id],
      );
      // The attempt failed and the next one is 30 minutes away: the stuck timer starts after that.
      await worker
        .get(EmailDeliveryService)
        .recordFailure(entry.id, new Error('smtp down'), false, 30 * 60_000);
      expect((await relay.run(5 * 60_000)).requeued).toBe(0);
      expect(await statusOf(entry.id)).toBe('queued');
      expect((await row(entry.id)).last_error).toBe('smtp down');
      await database.pool.query(`update email_outbox set status = 'sent' where id = $1`, [
        entry.id,
      ]);
    });

    it('leaves a recently queued row alone', async () => {
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to: recipient(), variables: { name: 'Ada' } }),
      );
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() where id = $1`,
        [entry.id],
      );
      expect((await relay.run(60_000)).requeued).toBe(0);
      expect(await statusOf(entry.id)).toBe('queued');
      await database.pool.query(`update email_outbox set status = 'sent' where id = $1`, [
        entry.id,
      ]);
    });

    it('judges the stuck timeout by the database clock, not the clock of the process', async () => {
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to: recipient(), variables: { name: 'Ada' } }),
      );
      await database.pool.query(
        `update email_outbox set status = 'queued', queued_at = now() where id = $1`,
        [entry.id],
      );
      // A worker whose clock runs an hour ahead must not requeue a row that was queued just now.
      const real = Date.now;
      Date.now = () => real() + 3_600_000;
      try {
        expect((await relay.run(60_000)).requeued).toBe(0);
      } finally {
        Date.now = real;
      }
      expect(await statusOf(entry.id)).toBe('queued');
      await database.pool.query(`update email_outbox set status = 'sent' where id = $1`, [
        entry.id,
      ]);
    });

    it('does not lose a job added while no email consumer runs: the next worker sends it', async () => {
      const startWorker = (queues: string) => {
        process.env['WORKER_QUEUES'] = queues;
        return createWorkerTestApp({
          customize: (builder) =>
            builder.overrideProvider(EMAIL_JOB_OPTIONS).useValue(FAST_JOB_OPTIONS),
        }).finally(() => {
          process.env['WORKER_QUEUES'] = 'all';
        });
      };
      const to = recipient();
      const entry = await transactions.run(() =>
        outbox.enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );

      // The consumer is gone (killed). Only a relay runs, so the job waits in Redis.
      await worker.close();
      try {
        const relayOnly = await startWorker('outbox-relay');
        try {
          expect((await relayOnly.get(OutboxRelayService).run()).queued).toBeGreaterThanOrEqual(1);
          await new Promise((resolve) => setTimeout(resolve, 1500));
          expect(await statusOf(entry.id)).toBe('queued');
          expect(await mailpit.messagesTo(to)).toHaveLength(0);
        } finally {
          await relayOnly.close();
        }
      } finally {
        // The restarted worker picks the waiting job up.
        worker = await startWorker('all');
        relay = worker.get(OutboxRelayService);
        settings = worker.get(SettingsService);
      }
      await waitForStatus(entry.id, 'sent');
      expect(await mailpit.waitForMessages(to)).toHaveLength(1);
    });
  });
});
