import { loadCliConfigFromProcess, type CliConfig } from '../infrastructure/config';
import { createDatabase, createPool, type Database } from '../infrastructure/database';

/** Runs a command line script. Any error is printed and the process exits with code 1. */
export function run(main: () => Promise<void>): void {
  main().then(
    () => process.exit(0),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}

/** Loads the config from the environment, opens a one connection pool, runs `main` and always closes the pool. */
export async function withDatabase(
  main: (db: Database, config: CliConfig) => Promise<void>,
): Promise<void> {
  const config = loadCliConfigFromProcess();
  const pool = createPool(config.databaseUrl, 1);
  try {
    await main(createDatabase(pool), config);
  } finally {
    await pool.end();
  }
}
