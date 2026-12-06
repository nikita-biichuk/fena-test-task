import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkerTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { DatabaseService } from '../../src/infrastructure/database';
import { IdempotencyService } from '../../src/infrastructure/idempotency';
import { AuthMaintenanceService } from '../../src/modules/auth';
import {
  LOGIN_TOKEN_RETENTION_DAYS,
  MAINTENANCE_SWEEPER_INTERVAL_MS,
  MaintenanceService,
  SENT_EMAIL_RETENTION_DAYS,
  SESSION_RETENTION_DAYS,
} from '../../src/modules/maintenance';

/** A moment this long before the database clock, as a SQL expression (constants only). */
const ago = (interval: string) => `now() - interval '${interval}'`;
const fromNow = (interval: string) => `now() + interval '${interval}'`;

describe('maintenance sweeper', () => {
  let environment: TestEnvironment;
  let worker: INestApplicationContext;
  let database: DatabaseService;
  let maintenance: MaintenanceService;

  const query = async (sql: string, params: unknown[] = []) =>
    (await database.pool.query(sql, params)).rows;
  const labels = async (table: string, column: string) =>
    (await query(`select ${column} as label from ${table} order by 1`)).map(
      (row) => row.label as string,
    );

  const insertSession = (label: string, expiresAt: string, revokedAt: string | null = null) =>
    query(
      `insert into sessions (session_hash, kind, subject_id, expires_at, revoked_at)
       values ($1, 'customer', $2, ${expiresAt}, ${revokedAt ?? 'null'})`,
      [label, randomUUID()],
    );
  const insertToken = (label: string, expiresAt: string, consumedAt: string | null = null) =>
    query(
      `insert into login_tokens (token_hash, kind, subject_id, expires_at, consumed_at)
       values ($1, 'customer', $2, ${expiresAt}, ${consumedAt ?? 'null'})`,
      [label, randomUUID()],
    );
  const insertEmail = (label: string, status: string, sentAt: string | null) =>
    query(
      `insert into email_outbox (type, to_email, status, sent_at, failed_at)
       values ('test', $1, $2, ${sentAt ?? 'null'}, ${status === 'failed' ? ago('200 days') : 'null'})`,
      [`${label}@example.com`, status],
    );
  const insertKey = (label: string, expiresAt: string, status = 'completed') =>
    query(
      `insert into idempotency_keys
         (endpoint, resource_id, key, request_hash, status, lease_token, response_status, response_body, expires_at)
       values ('orders.pay', $1, $2, 'hash', $3, $4, $5, $6, ${expiresAt})`,
      [
        randomUUID(),
        label,
        status,
        randomUUID(),
        status === 'completed' ? 200 : null,
        status === 'completed' ? '{}' : null,
      ],
    );

  beforeAll(async () => {
    // Only the email queue is consumed, so the hourly job never runs behind a test's back.
    environment = await createTestEnvironment({ WORKER_QUEUES: 'email' });
    worker = await createWorkerTestApp();
    database = worker.get(DatabaseService);
    maintenance = worker.get(MaintenanceService, { strict: false });
  });

  afterAll(async () => {
    await worker.close();
    await environment.cleanup();
  });

  beforeEach(async () => {
    await query('delete from sessions');
    await query('delete from login_tokens');
    await query('delete from email_outbox');
    await query('delete from idempotency_keys');
  });

  it('keeps the retention periods the spec names', () => {
    expect([SESSION_RETENTION_DAYS, LOGIN_TOKEN_RETENTION_DAYS, SENT_EMAIL_RETENTION_DAYS]).toEqual(
      [7, 1, 90],
    );
    expect(MAINTENANCE_SWEEPER_INTERVAL_MS).toBe(3_600_000);
  });

  it('deletes sessions expired or revoked over 7 days ago and keeps every other one', async () => {
    await insertSession('expired-long-ago', ago('8 days'));
    await insertSession('expired-just-over', ago('7 days 1 minute'));
    await insertSession('revoked-long-ago', fromNow('3 days'), ago('8 days'));
    await insertSession('revoked-just-over', fromNow('3 days'), ago('7 days 1 minute'));
    await insertSession('expired-just-inside', ago('6 days 23 hours 59 minutes'));
    await insertSession(
      'revoked-just-inside',
      fromNow('3 days'),
      ago('6 days 23 hours 59 minutes'),
    );
    await insertSession('expired-yesterday', ago('1 day'));
    await insertSession('active', fromNow('3 days'));

    const counts = await maintenance.run();

    expect(counts.sessions).toBe(4);
    expect(await labels('sessions', 'session_hash')).toEqual([
      'active',
      'expired-just-inside',
      'expired-yesterday',
      'revoked-just-inside',
    ]);
  });

  it('deletes login tokens used or expired over a day ago and keeps the rest', async () => {
    await insertToken('used-long-ago', ago('2 days'), ago('2 days 5 minutes'));
    await insertToken('used-just-over', fromNow('1 hour'), ago('1 day 1 minute'));
    await insertToken('expired-long-ago', ago('2 days'));
    await insertToken('expired-just-over', ago('1 day 1 minute'));
    await insertToken('used-just-inside', fromNow('1 hour'), ago('23 hours 59 minutes'));
    await insertToken('expired-just-inside', ago('23 hours 59 minutes'));
    await insertToken('unused-live', fromNow('10 minutes'));

    const counts = await maintenance.run();

    expect(counts.loginTokens).toBe(4);
    expect(await labels('login_tokens', 'token_hash')).toEqual([
      'expired-just-inside',
      'unused-live',
      'used-just-inside',
    ]);
  });

  it('deletes only sent emails over 90 days old, never a failed, queued or pending one', async () => {
    await insertEmail('sent-long-ago', 'sent', ago('200 days'));
    await insertEmail('sent-just-over', 'sent', ago('90 days 1 minute'));
    await insertEmail('sent-just-inside', 'sent', ago('89 days 23 hours 59 minutes'));
    await insertEmail('sent-recently', 'sent', ago('1 hour'));
    await insertEmail('failed-old', 'failed', null);
    await insertEmail('queued-old', 'queued', null);
    await insertEmail('pending-old', 'pending', null);
    await query(`update email_outbox set created_at = ${ago('300 days')}`);

    const counts = await maintenance.run();

    expect(counts.sentEmails).toBe(2);
    expect(await labels('email_outbox', 'to_email')).toEqual([
      'failed-old@example.com',
      'pending-old@example.com',
      'queued-old@example.com',
      'sent-just-inside@example.com',
      'sent-recently@example.com',
    ]);
  });

  it('deletes expired idempotency keys and keeps one inside its 24 hours', async () => {
    await insertKey('expired-completed', ago('1 second'));
    await insertKey('expired-claim', ago('1 hour'), 'in_progress');
    await insertKey('live-completed', fromNow('23 hours'));
    await insertKey('live-claim', fromNow('23 hours'), 'in_progress');

    const counts = await maintenance.run();

    expect(counts.idempotencyKeys).toBe(2);
    expect(await labels('idempotency_keys', 'key')).toEqual(['live-claim', 'live-completed']);
  });

  it('deletes in batches, and a run stops at its cap so the next run finishes the backlog', async () => {
    for (let n = 0; n < 5; n += 1) await insertSession(`old-${n}`, ago('30 days'));
    const auth = worker.get(AuthMaintenanceService, { strict: false });
    const options = { olderThanDays: SESSION_RETENTION_DAYS };

    expect(await auth.purgeSessions({ ...options, batchSize: 2, maxBatches: 2 })).toBe(4);
    expect(await query('select 1 from sessions')).toHaveLength(1);
    expect(await auth.purgeSessions({ ...options, batchSize: 2, maxBatches: 2 })).toBe(1);
    expect(await query('select 1 from sessions')).toHaveLength(0);
  });

  it('is harmless when two runs overlap: every row is deleted once and nothing fails', async () => {
    for (let n = 0; n < 300; n += 1) await insertSession(`old-${n}`, ago('30 days'));
    for (let n = 0; n < 100; n += 1) await insertToken(`old-${n}`, ago('30 days'));
    await insertSession('active', fromNow('3 days'));
    const auth = worker.get(AuthMaintenanceService, { strict: false });

    const [first, second] = await Promise.all([
      auth.purgeSessions({ olderThanDays: SESSION_RETENTION_DAYS, batchSize: 10, maxBatches: 100 }),
      auth.purgeSessions({ olderThanDays: SESSION_RETENTION_DAYS, batchSize: 10, maxBatches: 100 }),
    ]);
    expect(first + second).toBe(300);

    const [one, two] = await Promise.all([maintenance.run(), maintenance.run()]);
    expect(one.loginTokens + two.loginTokens).toBe(100);
    expect(await labels('sessions', 'session_hash')).toEqual(['active']);
    expect(await query('select 1 from login_tokens')).toHaveLength(0);
  });

  it('runs again with nothing to do', async () => {
    expect(await maintenance.run()).toEqual({
      sessions: 0,
      loginTokens: 0,
      sentEmails: 0,
      idempotencyKeys: 0,
    });
  });

  it('lets the other purges finish when one fails, then reports the failure', async () => {
    await insertSession('old', ago('30 days'));
    const idempotency = worker.get(IdempotencyService, { strict: false });
    const failing = vi
      .spyOn(idempotency, 'purgeExpired')
      .mockRejectedValueOnce(new Error('database went away'));

    await expect(maintenance.run()).rejects.toThrow('database went away');

    expect(failing).toHaveBeenCalledTimes(1);
    expect(await query('select 1 from sessions')).toHaveLength(0);
    failing.mockRestore();
  });
});
