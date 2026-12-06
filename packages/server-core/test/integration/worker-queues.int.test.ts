import 'reflect-metadata';
import type { INestApplicationContext } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { createWorkerTestApp, waitFor } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { MailpitClient } from '../helpers/mailpit';
import { DatabaseService, TransactionRunner } from '../../src/infrastructure/database';
import { OutboxService } from '../../src/modules/notifications';
import { QueuesService, WorkerRunner } from '../../src/infrastructure/queue';

describe('worker queue selection (WORKER_QUEUES)', () => {
  let environment: TestEnvironment;
  const workers: INestApplicationContext[] = [];

  beforeAll(async () => {
    environment = await createTestEnvironment();
  });

  afterEach(async () => {
    await Promise.all(workers.splice(0).map((worker) => worker.close()));
    Object.assign(process.env, environment.env);
  });

  afterAll(() => environment.cleanup());

  const startWorker = async (queues: string) => {
    process.env['WORKER_QUEUES'] = queues;
    const worker = await createWorkerTestApp();
    workers.push(worker);
    return worker;
  };

  it('consumes only the listed queue', async () => {
    const worker = await startWorker('email');
    expect(worker.get(WorkerRunner).activeQueues).toEqual(['email']);
  });

  it('consumes every queue with all', async () => {
    const worker = await startWorker('all');
    expect(worker.get(WorkerRunner).activeQueues.sort()).toEqual([
      'email',
      'expiry-sweeper',
      'maintenance-sweeper',
      'order-expiry',
      'outbox-relay',
      'refund-sweeper',
      'refunds',
    ]);
  });

  it('does not run the relay when only the email queue is enabled, and does when all are', async () => {
    const mailpit = new MailpitClient(environment.mailpitUrl);
    const emailOnly = await startWorker('email');
    const database = emailOnly.get(DatabaseService);
    const to = `queues-${Date.now()}@example.com`;
    const entry = await emailOnly
      .get(TransactionRunner)
      .run(() =>
        emailOnly.get(OutboxService).enqueue({ type: 'test', to, variables: { name: 'Ada' } }),
      );

    // A relay job is waiting, but nothing consumes the relay queue here.
    await emailOnly.get(QueuesService).get(QUEUE_NAMES.outboxRelay).add('relay', {});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const pending = await database.pool.query('select status from email_outbox where id = $1', [
      entry.id,
    ]);
    expect(pending.rows[0].status).toBe('pending');
    expect(
      await emailOnly.get(QueuesService).get(QUEUE_NAMES.outboxRelay).getWaitingCount(),
    ).toBeGreaterThan(0);
    expect(await mailpit.messagesTo(to)).toHaveLength(0);
    await emailOnly.close();
    workers.length = 0;

    // A worker with every queue picks up the waiting relay job, queues the row, and sends it.
    const full = await startWorker('all');
    await mailpit.waitForMessages(to, 1, 30_000);
    await waitFor(async () => {
      const result = await full
        .get(DatabaseService)
        .pool.query('select status from email_outbox where id = $1', [entry.id]);
      return result.rows[0].status === 'sent' ? true : undefined;
    });
  });
});
