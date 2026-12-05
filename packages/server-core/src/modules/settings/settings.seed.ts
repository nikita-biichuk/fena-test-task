import { SETTING_DEFAULTS, SETTING_KEYS } from '@fena-test-task/shared';
import type { Database } from '../../infrastructure/database';
import { settings } from './settings.schema';

/**
 * Inserts every setting that is missing, with its default. A setting that already exists is
 * never touched, so re-seeding cannot overwrite what an admin changed.
 */
export async function seedSettings(db: Database): Promise<void> {
  await db
    .insert(settings)
    .values(SETTING_KEYS.map((key) => ({ key, value: SETTING_DEFAULTS[key] })))
    .onConflictDoNothing({ target: settings.key });
}
