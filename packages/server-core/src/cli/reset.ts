import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { seedProducts } from '../modules/catalog';
import { loadConfigFromProcess } from '../modules/config';
import { seedCustomers } from '../modules/customers';
import { createDatabase, createPool, runMigrations } from '../modules/database';
import { seedEmailTemplates } from '../modules/notifications';
import { seedSettings } from '../modules/settings';
import { run } from './run';

// `pnpm db:reset`: drops everything, migrates and seeds, so the database is back to its seeded
// defaults. Destructive, so it refuses to run in production.
run(async () => {
  const config = loadConfigFromProcess();
  if (config.isProduction) throw new Error('db:reset refuses to run with NODE_ENV=production.');

  const pool = createPool(config.databaseUrl, 1);
  try {
    const db = createDatabase(pool);
    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`create schema public`);
    await runMigrations(db, resolve(process.cwd(), 'drizzle'));
    await db.transaction(async (tx) => {
      await seedSettings(tx);
      await seedEmailTemplates(tx);
      await seedCustomers(tx);
      await seedProducts(tx);
    });
    console.log('Database reset to the seeded defaults.');
  } finally {
    await pool.end();
  }
});
