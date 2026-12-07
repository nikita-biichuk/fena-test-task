import 'reflect-metadata';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { CatalogModule, CatalogService } from '../../src/modules/catalog';
import { ConfigModule } from '../../src/infrastructure/config';
import { CustomersModule, CustomersService } from '../../src/modules/customers';
import {
  DatabaseModule,
  DatabaseService,
  TransactionRunner,
} from '../../src/infrastructure/database';
import { NotificationsModule, OutboxService } from '../../src/modules/notifications';
import { RequestContext } from '../../src/infrastructure/logging';
import { AuditModule, AuditService } from '../../src/modules/audit';

describe('transactions across modules and the audit log', () => {
  let environment: TestEnvironment;
  let moduleRef: TestingModule;
  let transactions: TransactionRunner;
  let database: DatabaseService;
  let audit: AuditService;
  let customers: CustomersService;
  let catalog: CatalogService;
  let outbox: OutboxService;

  beforeAll(async () => {
    environment = await createTestEnvironment();
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forWorker(),
        DatabaseModule,
        AuditModule,
        CustomersModule,
        CatalogModule,
        NotificationsModule,
      ],
    }).compile();
    await moduleRef.init();
    transactions = moduleRef.get(TransactionRunner);
    database = moduleRef.get(DatabaseService);
    audit = moduleRef.get(AuditService);
    customers = moduleRef.get(CustomersService);
    catalog = moduleRef.get(CatalogService);
    outbox = moduleRef.get(OutboxService);
  });

  afterAll(async () => {
    await moduleRef.close();
    await environment.cleanup();
  });

  const count = async (table: string, where = 'true'): Promise<number> => {
    const result = await database.pool.query(
      `select count(*)::int as n from ${table} where ${where}`,
    );
    return result.rows[0].n as number;
  };

  const writeEverything = async (suffix: string) => {
    const customer = await customers.upsertByEmail({
      name: 'Tx Customer',
      email: `tx-${suffix}@example.com`,
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
    });
    await catalog.upsertByName({
      name: `Tx Product ${suffix}`,
      shortDescription: 'x',
      inStock: 3,
      allowSellingWhenOutOfStock: false,
      category: null,
      priceList: { gbpMinor: 100 },
    });
    await audit.record({
      action: 'customer.updated',
      actor: { type: 'system' },
      target: { type: 'customer', id: customer.id },
    });
    await outbox.enqueue({
      type: 'test',
      to: `tx-${suffix}@example.com`,
      variables: { name: 'Tx' },
      target: { type: 'customer', id: customer.id },
    });
  };

  it('rolls back rows written through several modules, an audit row and an outbox row', async () => {
    await expect(
      transactions.run(async () => {
        await writeEverything('rollback');
        throw new Error('forced rollback');
      }),
    ).rejects.toThrow('forced rollback');

    expect(await count('customers', "email = 'tx-rollback@example.com'")).toBe(0);
    expect(await count('products', "name = 'Tx Product rollback'")).toBe(0);
    expect(await count('audit_logs', "action = 'customer.updated'")).toBe(0);
    expect(await count('email_outbox', "to_email = 'tx-rollback@example.com'")).toBe(0);
  });

  it('commits all of them together', async () => {
    await transactions.run(() => writeEverything('commit'));

    expect(await count('customers', "email = 'tx-commit@example.com'")).toBe(1);
    expect(await count('products', "name = 'Tx Product commit'")).toBe(1);
    expect(await count('audit_logs', "action = 'customer.updated'")).toBe(1);
    expect(await count('email_outbox', "to_email = 'tx-commit@example.com'")).toBe(1);
  });

  it('joins an outer transaction when run is nested', async () => {
    await expect(
      transactions.run(async () => {
        await transactions.run(() => writeEverything('nested'));
        throw new Error('outer fails');
      }),
    ).rejects.toThrow('outer fails');
    expect(await count('customers', "email = 'tx-nested@example.com'")).toBe(0);
  });

  it('does not leak a transaction to unrelated work running at the same time', async () => {
    let release!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const inside = transactions.run(async () => {
      await writeEverything('isolated');
      await hold;
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    // Outside the transaction the uncommitted rows are invisible.
    expect(await count('customers', "email = 'tx-isolated@example.com'")).toBe(0);
    release();
    await inside;
    expect(await count('customers', "email = 'tx-isolated@example.com'")).toBe(1);
  });

  it('rejects updating, deleting and truncating audit rows at the database level', async () => {
    await audit.record({ action: 'customer.updated', actor: { type: 'system' } });
    await expect(database.pool.query("update audit_logs set outcome = 'failure'")).rejects.toThrow(
      /append only/,
    );
    await expect(database.pool.query('delete from audit_logs')).rejects.toThrow(/append only/);
    await expect(database.pool.query('truncate audit_logs')).rejects.toThrow(/append only/);
    expect(await count('audit_logs')).toBeGreaterThan(0);
  });

  it("allows only the redaction of a customer's name, email and reason, and only when asked for", async () => {
    const target = { type: 'customer', id: 'c-redact' } as const;
    const metadata = {
      changes: { name: { from: 'Ada', to: 'Ada B' }, status: { from: 'a', to: 'b' } },
    };
    await audit.record({ action: 'customer.updated', actor: { type: 'system' }, target, metadata });
    const run = async (statement: string) => {
      const client = await database.pool.connect();
      try {
        await client.query('begin');
        await client.query("select set_config('app.audit_redaction', 'on', true)");
        await client.query(statement);
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    };
    const where = "where target_type = 'customer' and target_id = 'c-redact'";

    // Without the setting the redaction is refused like any update.
    await expect(
      database.pool.query(`update audit_logs set redacted_at = now() ${where}`),
    ).rejects.toThrow(/append only/);
    // With it, anything but the three personal fields is still refused.
    await expect(
      run(`update audit_logs set outcome = 'failure', redacted_at = now() ${where}`),
    ).rejects.toThrow(/append only/);
    await expect(
      run(
        `update audit_logs set metadata = jsonb_set(metadata, '{changes,status,to}', '"x"'), redacted_at = now() ${where}`,
      ),
    ).rejects.toThrow(/append only/);
    await expect(run(`delete from audit_logs ${where}`)).rejects.toThrow(/append only/);
    await expect(run('truncate audit_logs')).rejects.toThrow(/append only/);
    // The personal field, with the stamp, goes through, once.
    await run(
      `update audit_logs set metadata = jsonb_set(metadata, '{changes,name,to}', '"-"'), redacted_at = now() ${where}`,
    );
    await expect(
      run(
        `update audit_logs set metadata = jsonb_set(metadata, '{changes,name,to}', '"+"'), redacted_at = now() ${where}`,
      ),
    ).rejects.toThrow(/append only/);
  });

  it('lists the audit rows of a target, newest last', async () => {
    const target = { type: 'order', id: 'order-1' } as const;
    await audit.record({ action: 'customer.updated', actor: { type: 'admin', id: 'a1' }, target });
    await audit.record({
      action: 'product.updated',
      actor: { type: 'system' },
      target,
      outcome: 'failure',
    });
    await audit.record({
      action: 'customer.updated',
      actor: { type: 'system' },
      target: { type: 'order', id: 'other' },
    });
    await audit.record({ action: 'notification.email_sent', actor: { type: 'system' }, target });

    const rows = await audit.listForTarget(target);
    expect(rows.map((row) => row.action)).toEqual([
      'customer.updated',
      'product.updated',
      'notification.email_sent',
    ]);
    expect(rows[0]).toMatchObject({
      category: 'customer',
      outcome: 'success',
      actor: { type: 'admin', id: 'a1' },
    });
    expect(rows[1]).toMatchObject({ category: 'product', outcome: 'failure' });
    expect(rows[2]?.category).toBe('notification');
  });

  it('stamps the audit row with the request id of the current request', async () => {
    const row = await RequestContext.run('request-abc-123', () =>
      audit.record({ action: 'customer.updated', actor: { type: 'system' } }),
    );
    expect(row.requestId).toBe('request-abc-123');
    expect(
      (await audit.record({ action: 'customer.updated', actor: { type: 'system' } })).requestId,
    ).toBeNull();
  });

  it('refuses secrets and message bodies in metadata', async () => {
    await expect(
      audit.record({
        action: 'customer.updated',
        actor: { type: 'system' },
        metadata: { changes: {}, token: 'x' },
      }),
    ).rejects.toThrow(/must not contain secrets/);
    await expect(
      audit.record({
        action: 'customer.updated',
        actor: { type: 'system' },
        metadata: { nested: { cookie: 'x' } } as never,
      }),
    ).rejects.toThrow(/must not contain secrets/);
  });

  it('gives the pool timeouts, so a hung Postgres fails requests instead of queueing them forever', async () => {
    expect(database.pool.options.connectionTimeoutMillis).toBe(5000);
    const { rows } = await database.pool.query(
      `select current_setting('statement_timeout') as statement,
              current_setting('idle_in_transaction_session_timeout') as idle`,
    );
    expect(rows[0]).toEqual({ statement: '30s', idle: '1min' });
  });

  it('runs afterCommit callbacks after the outermost commit only, and never on rollback', async () => {
    const calls: string[] = [];
    await transactions.run(async () => {
      await transactions.run(async () => transactions.afterCommit(() => calls.push('inner')));
      transactions.afterCommit(() => calls.push('outer'));
      expect(calls).toEqual([]);
    });
    expect(calls).toEqual(['inner', 'outer']);

    await expect(
      transactions.run(async () => {
        transactions.afterCommit(() => calls.push('rolled back'));
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(calls).toEqual(['inner', 'outer']);

    transactions.afterCommit(() => calls.push('no transaction'));
    expect(calls).toEqual(['inner', 'outer', 'no transaction']);
  });
});
