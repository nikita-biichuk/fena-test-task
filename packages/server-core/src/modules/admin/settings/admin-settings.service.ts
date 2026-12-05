import { Injectable } from '@nestjs/common';
import type { AdminSettingsResponse, UpdateSettingsRequest } from '@fena-test-task/shared';
import type { AuditActor } from '../../audit';
import { SettingsService } from '../../settings';

/** The admin's view of the runtime settings: every value with who last changed it, and the change. */
@Injectable()
export class AdminSettingsService {
  constructor(private readonly settings: SettingsService) {}

  /** Every setting value and who last changed each. */
  async get(): Promise<AdminSettingsResponse> {
    const [settings, changes] = await Promise.all([
      this.settings.getAll(),
      this.settings.lastChanges(),
    ]);
    const byKey = new Map(changes.map((change) => [change.key, change]));
    return {
      settings,
      entries: (Object.keys(settings) as (keyof typeof settings)[]).map((key) => ({
        key,
        updatedAt: byKey.get(key)?.updatedAt.toISOString() ?? null,
        updatedBy: byKey.get(key)?.updatedBy ?? null,
      })),
    };
  }

  /** Changes any subset of the settings, all or nothing, audited with before and after values. */
  async update(changes: UpdateSettingsRequest, actor: AuditActor): Promise<AdminSettingsResponse> {
    await this.settings.updateMany(changes, actor);
    return this.get();
  }
}
