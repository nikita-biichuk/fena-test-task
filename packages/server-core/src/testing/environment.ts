import { randomBytes } from 'node:crypto';
import { Redis } from 'ioredis';
import { inject } from 'vitest';
import { createPool } from '../modules/database';

/** Isolated infrastructure for one test file: its own database, Redis database and env. */
export interface TestEnvironment {
  env: Record<string, string>;
  databaseUrl: string;
  redisUrl: string;
  smtpHost: string;
  smtpPort: number;
  mailpitUrl: string;
  /** Drops the database, flushes the Redis database and restores `process.env`. */
  cleanup: () => Promise<void>;
}

// 62 and 63 belong to the app bootstrap tests (see global-setup.ts).
const MAX_REDIS_DATABASES = 62;

/**
 * Gives a test file its own database (copied from the migrated template, so it starts empty),
 * its own Redis database number, and sets `process.env` so the real config picks them up.
 */
export async function createTestEnvironment(
  overrides: Record<string, string> = {},
): Promise<TestEnvironment> {
  const infra = inject('infra');
  if (!infra) {
    throw new Error(
      'Test infrastructure is missing. Run the tests through `pnpm test`, with Docker running.',
    );
  }

  const databaseName = `t_${randomBytes(6).toString('hex')}`;
  const admin = createPool(infra.postgresUrl, 1);
  await admin.query(`create database ${databaseName} template ${infra.templateDatabase}`);
  const databaseUrl = withPath(infra.postgresUrl, `/${databaseName}`);

  // Reserve a Redis database number through a lock key in database 0, so parallel files
  // (and parallel Vitest projects) never share one.
  const locks = new Redis(infra.redisUrl);
  const redisDatabase = await reserveRedisDatabase(locks);
  const redisUrl = `${infra.redisUrl}/${redisDatabase}`;
  const redis = new Redis(redisUrl);
  await redis.flushdb();

  const env: Record<string, string> = {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    SMTP_HOST: infra.smtpHost,
    SMTP_PORT: String(infra.smtpPort),
    WEB_ORIGIN: 'http://localhost:5173',
    WORKER_QUEUES: 'all',
    ...overrides,
  };
  const previous = new Map(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);

  return {
    env,
    databaseUrl,
    redisUrl,
    smtpHost: infra.smtpHost,
    smtpPort: infra.smtpPort,
    mailpitUrl: infra.mailpitUrl,
    cleanup: async () => {
      for (const [key, value] of previous) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      await redis.flushdb();
      redis.disconnect();
      await locks.del(lockKey(redisDatabase));
      locks.disconnect();
      await admin.query(`drop database if exists ${databaseName} with (force)`);
      await admin.end();
    },
  };
}

function withPath(url: string, pathname: string): string {
  const parsed = new URL(url);
  parsed.pathname = pathname;
  return parsed.toString();
}

const lockKey = (database: number): string => `test:redis-database:${database}`;

async function reserveRedisDatabase(locks: Redis): Promise<number> {
  for (let database = 1; database <= MAX_REDIS_DATABASES; database += 1) {
    // Expires on its own, so a crashed run never blocks the next one.
    if ((await locks.set(lockKey(database), '1', 'EX', 900, 'NX')) === 'OK') return database;
  }
  throw new Error('No free Redis database for this test file.');
}
