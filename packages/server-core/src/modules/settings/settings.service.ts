import { Injectable, Logger } from '@nestjs/common';
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  settingSchemas,
  type SettingKey,
  type SettingValue,
  type Settings,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import type { AuditMetadata } from '@fena-test-task/shared';
import { TransactionRunner } from '../database';
import { ValidationError } from '../errors';
import { SettingsRepository } from './settings.repository';

/**
 * How long a process keeps a read of the settings table. Every api and worker instance
 * therefore sees a change within this time, with no restart. Must stay well under 15 seconds.
 */
export const SETTINGS_CACHE_TTL_MS = 5000;

/** The one way to read and change runtime settings. */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private cache: { values: Settings; loadedAt: number } | undefined;
  private loading: Promise<Settings> | undefined;

  constructor(
    private readonly repository: SettingsRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** Reads one setting, from the cache when it is fresh. */
  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    return (await this.getAll())[key];
  }

  /** Reads every setting, from the cache when it is fresh. */
  async getAll(): Promise<Settings> {
    const cached = this.cache;
    if (cached && Date.now() - cached.loadedAt < SETTINGS_CACHE_TTL_MS) return cached.values;
    // Concurrent readers share one query.
    this.loading ??= this.load().finally(() => {
      this.loading = undefined;
    });
    return this.loading;
  }

  /**
   * Changes one setting. The value is checked against the shared schema, the change is audited
   * with its before and after values in the same transaction, and this instance's cache is dropped.
   */
  async update<K extends SettingKey>(
    key: K,
    value: unknown,
    actor: AuditActor,
  ): Promise<SettingValue<K>> {
    const parsed = settingSchemas[key].safeParse(value);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((issue) => ({
          path: [key, ...issue.path.map(String)].join('.'),
          message: issue.message,
        })),
      );
    }
    const next = parsed.data as SettingValue<K>;
    await this.transactions.run(async () => {
      const existing = await this.repository.findForUpdate(key);
      const before = existing ? existing.value : SETTING_DEFAULTS[key];
      await this.repository.upsert(key, next, actor.id ?? actor.type);
      await this.audit.record({
        action: 'system.setting_updated',
        actor,
        target: { type: 'setting', id: key },
        metadata: { changes: { [key]: { from: before, to: next } } as AuditMetadata['changes'] },
      });
    });
    this.cache = undefined;
    return next;
  }

  private async load(): Promise<Settings> {
    const rows = await this.repository.findAll();
    const stored = new Map(rows.map((row) => [row.key, row.value]));
    const values = { ...SETTING_DEFAULTS } as Record<SettingKey, unknown>;
    for (const key of SETTING_KEYS) {
      if (!stored.has(key)) continue;
      const parsed = settingSchemas[key].safeParse(stored.get(key));
      if (parsed.success) {
        values[key] = parsed.data;
      } else {
        // A value edited by hand outside its bounds is ignored: fall back to the default.
        this.logger.error(`Setting ${key} in the database is invalid, using the default.`);
      }
    }
    const result = values as Settings;
    this.cache = { values: result, loadedAt: Date.now() };
    return result;
  }
}
