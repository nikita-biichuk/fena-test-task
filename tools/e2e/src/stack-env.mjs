// The environment of the Playwright stack: the example values of the api, the worker, the web app and
// the database scripts (their `.env.example` files, never a `.env`), pointed at a database, a Redis
// database and ports of its own, so an end to end run never touches the data or the servers of
// `pnpm dev`. Every variable those examples define is set here, so a `.env` beside an app (which
// Node loads without overriding what is already set) cannot change the run.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository root. */
export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Where the stack listens. Different from `pnpm dev` (8888 and 3000) so both can run together. */
export const ports = { api: 3100, web: 5273 };

/** Name of the Postgres database the end to end run owns. */
export const e2eDatabase = 'fena_test_task_e2e';

/** Number of the Redis database the end to end run owns. */
export const e2eRedisDatabase = 14;

function parseEnvFile(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    values[key] = raw.replace(/^(['"])(.*)\1$/, '$2');
  }
  return values;
}

// Later entries win where two examples define the same variable (the api over the worker).
const exampleFiles = [
  'apps/web/.env.example',
  'packages/server-core/.env.example',
  'apps/worker/.env.example',
  'apps/api/.env.example',
];

function readExamples() {
  const values = {};
  for (const name of exampleFiles) {
    const file = join(repoRoot, name);
    if (existsSync(file)) Object.assign(values, parseEnvFile(readFileSync(file, 'utf8')));
  }
  return values;
}

/** Environment variables for every process of the stack (and for the database scripts). */
export function stackEnv() {
  const base = readExamples();

  const database = new URL(
    base.DATABASE_URL ?? 'postgres://fena_test_task:fena_test_task@localhost:5432/fena_test_task',
  );
  database.pathname = `/${e2eDatabase}`;
  const redis = new URL(base.REDIS_URL ?? 'redis://localhost:6379');
  redis.pathname = `/${e2eRedisDatabase}`;

  return {
    ...process.env,
    ...base,
    NODE_ENV: 'development',
    PORT: String(ports.api),
    DATABASE_URL: database.toString(),
    REDIS_URL: redis.toString(),
    WEB_ORIGIN: `http://localhost:${ports.web}`,
    WORKER_QUEUES: 'all',
    LOG_LEVEL: 'warn',
    AUTH_LOG_MAGIC_LINKS: 'false',
    VITE_API_URL: `http://localhost:${ports.api}/api`,
  };
}
