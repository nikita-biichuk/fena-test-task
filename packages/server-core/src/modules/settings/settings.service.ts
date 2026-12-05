import { isDeepStrictEqual } from 'node:util';
import { Injectable, Logger } from '@nestjs/common';
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  isSettingKey,
  settingSchemas,
  type AuditMetadata,
  type ProblemFieldError,
  type SettingKey,
  type SettingValue,
  type Settings,
} from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { TransactionRunner } from '../../infrastructure/database';
import { ValidationError, zodFieldErrors } from '../../infrastructure/errors';
import { SettingsRepository } from './settings.repository';

/**
 * Every api and worker instance sees a change within this time, with no restart. Must stay well
 * under 15 seconds.
 */
export const SETTINGS_CACHE_TTL_MS = 5000;

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private cache: { values: Settings; loadedAt: number } | undefined;
  private loading: Promise<Settings> | undefined;
  /** Bumped on every invalidation, so a load that started before it cannot refill the cache. */
  private generation = 0;

  constructor(
    private readonly repository: SettingsRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    return (await this.getAll())[key];
  }

  async getAll(): Promise<Settings> {
    const cached = this.cache;
    if (cached && Date.now() - cached.loadedAt < SETTINGS_CACHE_TTL_MS) return cached.values;
    // Concurrent readers share one query.
    if (!this.loading) {
      const loading: Promise<Settings> = this.load().finally(() => {
        if (this.loading === loading) this.loading = undefined;
      });
      this.loading = loading;
    }
    try {
      return await this.loading;
    } catch (error) {
      // The database is down or slow: serve the last known values rather than fail every caller.
      if (!cached) throw error;
      this.logger.error(
        `Could not reload settings, serving the last known values: ${(error as Error).message}`,
      );
      return cached.values;
    }
  }

  /**
   * No production route calls it (the admin page goes through `updateMany`); it is the entry point
   * of integration tests and scripts that set a single setting.
   */
  async update<K extends SettingKey>(
    key: K,
    value: unknown,
    actor: AuditActor,
  ): Promise<SettingValue<K>> {
    const parsed = settingSchemas[key].safeParse(value);
    if (!parsed.success) {
      throw new ValidationError(zodFieldErrors(parsed.error, [key]));
    }
    const next = parsed.data as SettingValue<K>;
    await this.transactions.run(async () => {
      const existing = await this.repository.findForUpdate(key);
      const before = existing ? existing.value : SETTING_DEFAULTS[key];
      await this.writeAudited(key, before, next, actor);
    });
    this.invalidateCache();
    return next;
  }

  /**
   * All or nothing: every value is checked against its shared schema first and one validation error
   * lists every bad field. A setting whose value did not change is left alone (no write, no audit
   * row).
   */
  async updateMany(
    changes: Partial<Record<SettingKey, unknown>>,
    actor: AuditActor,
  ): Promise<Settings> {
    const next = new Map<SettingKey, unknown>();
    const errors: ProblemFieldError[] = [];
    for (const key of SETTING_KEYS) {
      if (!(key in changes)) continue;
      const parsed = settingSchemas[key].safeParse(changes[key]);
      if (parsed.success) next.set(key, parsed.data);
      else errors.push(...zodFieldErrors(parsed.error, [key]));
    }
    if (errors.length > 0) throw new ValidationError(errors);

    let changed = false;
    await this.transactions.run(async () => {
      // A fixed key order, so two admins saving at once take the row locks the same way.
      for (const [key, value] of [...next].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const existing = await this.repository.findForUpdate(key);
        const before = existing ? existing.value : SETTING_DEFAULTS[key];
        if (isDeepStrictEqual(before, value)) continue;
        changed = true;
        await this.writeAudited(key, before, value, actor);
      }
    });
    if (changed) this.invalidateCache();
    return this.getAll();
  }

  private async writeAudited(
    key: SettingKey,
    before: unknown,
    value: unknown,
    actor: AuditActor,
  ): Promise<void> {
    await this.repository.upsert(key, value, actor.id ?? actor.type);
    await this.audit.record({
      action: 'system.setting_updated',
      actor,
      target: { type: 'setting', id: key },
      metadata: { changes: { [key]: { from: before, to: value } } as AuditMetadata['changes'] },
    });
  }

  private invalidateCache(): void {
    this.transactions.afterCommit(() => {
      this.generation += 1;
      this.cache = undefined;
      this.loading = undefined;
    });
  }

  async lastChanges(): Promise<{ key: SettingKey; updatedAt: Date; updatedBy: string | null }[]> {
    const rows = await this.repository.findAllCommitted();
    return rows.flatMap((row) =>
      isSettingKey(row.key)
        ? [{ key: row.key, updatedAt: row.updatedAt, updatedBy: row.updatedBy }]
        : [],
    );
  }

  private async load(): Promise<Settings> {
    const generation = this.generation;
    const rows = await this.repository.findAllCommitted();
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
    if (generation === this.generation) this.cache = { values: result, loadedAt: Date.now() };
    return result;
  }
}
