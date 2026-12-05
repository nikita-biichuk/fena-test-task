import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import { runMigrations } from '../infrastructure/database';
import { run, withDatabase } from './run';
import { runSeeds } from './seeds';

// `pnpm db:reset`: drops everything, migrates and seeds, so the database is back to its seeded
// defaults. Destructive, so it refuses to run in production.
run(() =>
  withDatabase(async (db, config) => {
    if (config.isProduction) throw new Error('db:reset refuses to run with NODE_ENV=production.');

    await db.execute(sql`drop schema if exists public cascade`);
    await db.execute(sql`drop schema if exists drizzle cascade`);
    await db.execute(sql`create schema public`);
    await runMigrations(db, resolve(process.cwd(), 'drizzle'));
    await db.transaction((tx) => runSeeds(tx));
    console.log('Database reset to the seeded defaults.');
  }),
);
