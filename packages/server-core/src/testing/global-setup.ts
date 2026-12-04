import { resolve } from 'node:path';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';
import { createDatabase, createPool, runMigrations } from '../modules/database';

/** Connection details of the containers shared by every test file of one run. */
export interface TestInfrastructure {
  /** Admin connection URL of the Postgres container, used to create one database per test file. */
  postgresUrl: string;
  /** Name of the migrated, empty database that every test database is copied from. */
  templateDatabase: string;
  /** Redis URL without a database number. Each test file takes its own database number. */
  redisUrl: string;
  smtpHost: string;
  smtpPort: number;
  mailpitUrl: string;
  /**
   * Ready to use env for the bootstrap tests of `apps/api` and `apps/worker`, which cannot
   * import the test helpers of this package. Each app has its own database and Redis database.
   */
  appEnv: { api: Record<string, string>; worker: Record<string, string> };
}

declare module 'vitest' {
  export interface ProvidedContext {
    infra: TestInfrastructure;
  }
}

const TEMPLATE_DATABASE = 'fena_template';

interface Running {
  infra: TestInfrastructure;
  stop: () => Promise<void>;
  users: number;
}

// Several Vitest projects (server-core, api, worker) share one main process. They all call this
// setup, so the containers are started once and stopped when the last project is done.
const SHARED_KEY = Symbol.for('fena.test-infrastructure');
type Shared = { [SHARED_KEY]?: Promise<Running> };

async function start(): Promise<Running> {
  const [postgres, redis, mailpit] = await Promise.all([
    new PostgreSqlContainer('postgres:17-alpine').start(),
    new GenericContainer('redis:7-alpine')
      .withExposedPorts(6379)
      // Same settings as docker-compose.yml, plus enough logical databases for parallel files.
      .withCommand([
        'redis-server',
        '--appendonly',
        'yes',
        '--maxmemory-policy',
        'noeviction',
        '--databases',
        '64',
      ])
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start(),
    new GenericContainer('axllent/mailpit:v1.27')
      .withExposedPorts(1025, 8025)
      .withWaitStrategy(Wait.forHttp('/livez', 8025))
      .start(),
  ]);

  await createTemplateDatabase(postgres);
  const redisUrl = `redis://${redis.getHost()}:${redis.getMappedPort(6379)}`;
  const smtpHost = mailpit.getHost();
  const smtpPort = mailpit.getMappedPort(1025);
  const appEnv = {
    api: await createAppEnv(
      postgres,
      'fena_app_api',
      `${redisUrl}/${APP_REDIS_DATABASES.api}`,
      smtpHost,
      smtpPort,
    ),
    worker: await createAppEnv(
      postgres,
      'fena_app_worker',
      `${redisUrl}/${APP_REDIS_DATABASES.worker}`,
      smtpHost,
      smtpPort,
    ),
  };

  const infra: TestInfrastructure = {
    postgresUrl: postgres.getConnectionUri(),
    templateDatabase: TEMPLATE_DATABASE,
    redisUrl,
    smtpHost,
    smtpPort,
    mailpitUrl: `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`,
    appEnv,
  };
  const containers: StartedTestContainer[] = [postgres, redis, mailpit];
  return {
    infra,
    users: 0,
    stop: async () => {
      await Promise.all(containers.map((container) => container.stop()));
    },
  };
}

// Redis database numbers 62 and 63 are reserved for the app bootstrap tests.
const APP_REDIS_DATABASES = { api: 62, worker: 63 } as const;

async function createAppEnv(
  postgres: StartedPostgreSqlContainer,
  database: string,
  redisUrl: string,
  smtpHost: string,
  smtpPort: number,
): Promise<Record<string, string>> {
  const admin = createPool(postgres.getConnectionUri(), 1);
  await admin.query(`create database ${database} template ${TEMPLATE_DATABASE}`);
  await admin.end();
  const url = new URL(postgres.getConnectionUri());
  url.pathname = `/${database}`;
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: url.toString(),
    REDIS_URL: redisUrl,
    SMTP_HOST: smtpHost,
    SMTP_PORT: String(smtpPort),
    WEB_ORIGIN: 'http://localhost:5173',
    WORKER_QUEUES: 'all',
  };
}

async function createTemplateDatabase(postgres: StartedPostgreSqlContainer): Promise<void> {
  const admin = createPool(postgres.getConnectionUri(), 1);
  await admin.query(`create database ${TEMPLATE_DATABASE}`);
  await admin.end();

  const url = new URL(postgres.getConnectionUri());
  url.pathname = `/${TEMPLATE_DATABASE}`;
  const pool = createPool(url.toString(), 1);
  try {
    await runMigrations(createDatabase(pool), resolve(import.meta.dirname, '../../drizzle'));
  } finally {
    // A template database cannot be copied while anything is connected to it.
    await pool.end();
  }
}

/** Vitest global setup: starts real Postgres, Redis and Mailpit with Testcontainers (Docker only). */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const shared = globalThis as Shared;
  shared[SHARED_KEY] ??= start();
  const running = await shared[SHARED_KEY];
  running.users += 1;
  project.provide('infra', running.infra);

  return async () => {
    running.users -= 1;
    if (running.users === 0) {
      delete shared[SHARED_KEY];
      await running.stop();
    }
  };
}
