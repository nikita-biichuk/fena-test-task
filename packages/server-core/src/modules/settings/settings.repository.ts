import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../infrastructure/database';
import { settings, type SettingRow } from './settings.schema';

/** Reads and writes setting rows. Uses the current transaction when there is one. */
@Injectable()
export class SettingsRepository {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Reads every row through the pool, never through the caller's open transaction, so the cache
   * only ever holds committed values.
   */
  findAllCommitted(): Promise<SettingRow[]> {
    return this.database.root.select().from(settings);
  }

  /** Reads one row and locks it, so two admins changing the same setting cannot interleave. */
  async findForUpdate(key: string): Promise<SettingRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(settings)
      .where(eq(settings.key, key))
      .for('update');
    return row;
  }

  async upsert(key: string, value: unknown, updatedBy: string | null): Promise<void> {
    await this.database.db
      .insert(settings)
      .values({ key, value, updatedBy })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updatedBy, updatedAt: new Date() },
      });
  }
}
