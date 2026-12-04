import { resolve } from 'node:path';
import { loadConfigFromProcess } from '../modules/config';
import { createDatabase, createPool, runMigrations } from '../modules/database';
import { run } from './run';

// `pnpm db:migrate`. The only thing that changes the schema. Apps never migrate on startup,
// because several instances may start at once.
run(async () => {
  const config = loadConfigFromProcess();
  const pool = createPool(config.databaseUrl, 1);
  try {
    await runMigrations(createDatabase(pool), resolve(process.cwd(), 'drizzle'));
    console.log('Migrations applied.');
  } finally {
    await pool.end();
  }
});
