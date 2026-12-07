import 'reflect-metadata';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { SETTING_DEFAULTS, SETTING_KEYS, settingSchemas } from '@fena-test-task/shared';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { AuditModule, AuditService } from '../../src/modules/audit';
import { ConfigModule } from '../../src/infrastructure/config';
import {
  DatabaseModule,
  DatabaseService,
  TransactionRunner,
  createDatabase,
} from '../../src/infrastructure/database';
import { ValidationError } from '../../src/infrastructure/errors';
import {
  SETTINGS_CACHE_TTL_MS,
  SettingsModule,
  SettingsService,
  seedSettings,
} from '../../src/modules/settings';

describe('settings', () => {
  let environment: TestEnvironment;
  let moduleRef: TestingModule;
  let settings: SettingsService;
  let database: DatabaseService;
  let audit: AuditService;

  beforeAll(async () => {
    environment = await createTestEnvironment();
    moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forWorker(), DatabaseModule, AuditModule, SettingsModule],
    }).compile();
    moduleRef.useLogger(false);
    await moduleRef.init();
    settings = moduleRef.get(SettingsService);
    database = moduleRef.get(DatabaseService);
    audit = moduleRef.get(AuditService);
    await seedSettings(createDatabase(database.pool));
  });

  afterEach(() => vi.useRealTimers());

  afterAll(async () => {
    await moduleRef.close();
    await environment.cleanup();
  });

  it('is seeded with the documented defaults', async () => {
    expect(await settings.getAll()).toEqual({
      orderExpiryMinutes: 10,
      refundWindowDays: 30,
      vatRates: { GB: 20, IE: 23 },
      maxQuantityPerLine: 99,
      emailFailureRate: 0,
      supportEmail: 'support@fena-test-task.example',
    });
    expect(SETTING_KEYS).toHaveLength(6);
    expect(await settings.get('vatRates')).toEqual(SETTING_DEFAULTS.vatRates);
  });

  it('picks up a change made in the database within 15 seconds, with no restart', async () => {
    expect(SETTINGS_CACHE_TTL_MS).toBeLessThan(15_000);
    expect(await settings.get('maxQuantityPerLine')).toBe(99);

    await database.pool.query(
      `update settings set value = '7'::jsonb where key = 'maxQuantityPerLine'`,
    );

    // Only the clock is faked, so the database and Redis clients keep working.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    expect(await settings.get('maxQuantityPerLine')).toBe(99); // still cached
    vi.setSystemTime(Date.now() + 15_000);
    expect(await settings.get('maxQuantityPerLine')).toBe(7);
  });

  it('is visible at once to the instance that made the change, and audits before and after', async () => {
    const value = await settings.update('orderExpiryMinutes', 20, { type: 'admin', id: 'admin-1' });
    expect(value).toBe(20);
    expect(await settings.get('orderExpiryMinutes')).toBe(20);

    const rows = await audit.listForTarget({ type: 'setting', id: 'orderExpiryMinutes' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'system.setting_updated',
      category: 'system',
      actor: { type: 'admin', id: 'admin-1' },
      metadata: { changes: { orderExpiryMinutes: { from: 10, to: 20 } } },
    });
  });

  it.each([
    ['orderExpiryMinutes', 0],
    ['orderExpiryMinutes', 61],
    ['orderExpiryMinutes', 1.5],
    ['refundWindowDays', 366],
    ['maxQuantityPerLine', 1000],
    ['emailFailureRate', 1.1],
    ['emailFailureRate', -0.1],
    ['vatRates', { GB: 101, IE: 23 }],
    ['vatRates', { GB: 20 }],
    ['vatRates', { GB: 20, IE: 23, FR: 20 }],
    ['orderExpiryMinutes', '10'],
  ] as const)('rejects %s = %j through the shared schema', async (key, value) => {
    expect(settingSchemas[key].safeParse(value).success).toBe(false);
    const before = await settings.get(key);
    await expect(settings.update(key, value, { type: 'admin', id: 'a' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(await settings.get(key)).toEqual(before);
  });

  it('accepts the edges of every bound', async () => {
    for (const [key, value] of [
      ['orderExpiryMinutes', 1],
      ['orderExpiryMinutes', 60],
      ['refundWindowDays', 365],
      ['maxQuantityPerLine', 999],
      ['emailFailureRate', 0],
      ['emailFailureRate', 1],
      ['vatRates', { GB: 0, IE: 100 }],
    ] as const) {
      expect(settingSchemas[key].safeParse(value).success).toBe(true);
    }
  });

  it('never overwrites a setting an admin changed when the seed runs again', async () => {
    await settings.update('refundWindowDays', 14, { type: 'admin', id: 'admin-1' });
    await seedSettings(createDatabase(database.pool));
    const result = await database.pool.query(
      `select value from settings where key = 'refundWindowDays'`,
    );
    expect(result.rows[0].value).toBe(14);
  });

  it('falls back to the default when a stored value is outside its bounds', async () => {
    await database.pool.query(
      `update settings set value = '5000'::jsonb where key = 'refundWindowDays'`,
    );
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    vi.setSystemTime(Date.now() + 20_000);
    expect(await settings.get('refundWindowDays')).toBe(SETTING_DEFAULTS.refundWindowDays);
  });

  describe('cache and transactions', () => {
    const admin = { type: 'admin', id: 'admin-1' } as const;

    it('never caches a value that only exists inside a transaction that rolls back', async () => {
      const transactions = moduleRef.get(TransactionRunner);
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
      vi.setSystemTime(Date.now() + 20_000); // the cache is stale: the next read loads
      await expect(
        transactions.run(async () => {
          await settings.update('emailFailureRate', 0.5, admin);
          // The first reader is inside the transaction, yet the shared cache must stay committed data.
          expect(await settings.get('emailFailureRate')).toBe(0);
          throw new Error('rolled back');
        }),
      ).rejects.toThrow('rolled back');
      expect(await settings.get('emailFailureRate')).toBe(0);
    });

    it('drops the cache only once the outermost transaction has committed', async () => {
      const transactions = moduleRef.get(TransactionRunner);
      expect(await settings.get('emailFailureRate')).toBe(0); // cached
      await transactions.run(async () => {
        await settings.update('emailFailureRate', 0.25, admin);
        // Not committed yet: a concurrent reader must not re-cache the old value after a drop.
        expect(await settings.get('emailFailureRate')).toBe(0);
      });
      expect(await settings.get('emailFailureRate')).toBe(0.25);
      await settings.update('emailFailureRate', 0, admin);
      expect(await settings.get('emailFailureRate')).toBe(0);
    });
  });
});
