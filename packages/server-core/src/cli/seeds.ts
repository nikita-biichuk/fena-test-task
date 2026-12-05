import { seedAdminAccounts } from '../modules/admin-accounts';
import { seedProducts } from '../modules/catalog';
import { COUPON_SEED_CUSTOMER_EMAILS, seedCoupons } from '../modules/coupons';
import { findCustomerIdsByEmail, seedCustomers } from '../modules/customers';
import type { Database } from '../infrastructure/database';
import { seedEmailTemplates } from '../modules/notifications';
import { seedSettings } from '../modules/settings';

/** Every seed by name. Customers come before coupons, which are assigned to them; the rest are independent. */
export const SEEDS: Record<string, (db: Database) => Promise<void>> = {
  admins: seedAdminAccounts,
  customers: seedCustomers,
  coupons: async (db) =>
    seedCoupons(db, await findCustomerIdsByEmail(db, COUPON_SEED_CUSTOMER_EMAILS)),
  products: seedProducts,
  settings: seedSettings,
  templates: seedEmailTemplates,
};

/** Runs the named seeds (all of them by default) with one database handle, reporting each as it finishes. */
export async function runSeeds(
  db: Database,
  names: string[] = Object.keys(SEEDS),
  onSeeded: (name: string) => void = () => undefined,
): Promise<void> {
  for (const name of names) {
    await (SEEDS[name] as (db: Database) => Promise<void>)(db);
    onSeeded(name);
  }
}
