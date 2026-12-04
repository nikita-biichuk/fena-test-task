import type { Database } from '../database';
import { admins } from './admins.schema';

const SEED_ADMINS = [{ name: 'Seed Admin', email: 'seed-admin@example.com' }];

/** Upserts the first admin by email. There is no bootstrap endpoint: the seed is how admins start. */
export async function seedAdmins(db: Database): Promise<void> {
  for (const admin of SEED_ADMINS) {
    await db
      .insert(admins)
      .values(admin)
      .onConflictDoUpdate({ target: admins.email, set: { name: admin.name } });
  }
}
