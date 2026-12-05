import { resolve } from 'node:path';
import { runMigrations } from '../infrastructure/database';
import { run, withDatabase } from './run';

// `pnpm db:migrate`. The only thing that changes the schema. Apps never migrate on startup,
// because several instances may start at once.
run(() =>
  withDatabase(async (db) => {
    await runMigrations(db, resolve(process.cwd(), 'drizzle'));
    console.log('Migrations applied.');
  }),
);
