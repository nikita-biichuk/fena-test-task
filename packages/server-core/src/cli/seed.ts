import { seedProducts } from '../modules/catalog';
import { loadConfigFromProcess } from '../modules/config';
import { seedCustomers } from '../modules/customers';
import { createDatabase, createPool, type Database } from '../modules/database';
import { seedEmailTemplates } from '../modules/notifications';
import { seedSettings } from '../modules/settings';
import { run } from './run';

// `pnpm db:seed` runs every seed, `pnpm db:seed <name>...` only the named ones. Every seed is
// safe to run again: customers and products are upserted by natural key, settings and
// templates are only inserted when missing, so an admin's edits survive.
const SEEDS: Record<string, (db: Database) => Promise<void>> = {
  customers: seedCustomers,
  products: seedProducts,
  settings: seedSettings,
  templates: seedEmailTemplates,
};

run(async () => {
  const requested = process.argv.slice(2);
  const unknown = requested.filter((name) => !(name in SEEDS));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown seed: ${unknown.join(', ')}. Available: ${Object.keys(SEEDS).join(', ')}`,
    );
  }
  const names = requested.length > 0 ? requested : Object.keys(SEEDS);

  const config = loadConfigFromProcess();
  const pool = createPool(config.databaseUrl, 1);
  try {
    await createDatabase(pool).transaction(async (tx) => {
      for (const name of names) {
        await (SEEDS[name] as (db: Database) => Promise<void>)(tx);
        console.log(`Seeded ${name}.`);
      }
    });
  } finally {
    await pool.end();
  }
});
