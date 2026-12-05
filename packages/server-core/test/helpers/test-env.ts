/** Number of logical Redis databases the test Redis container is started with. */
export const REDIS_DATABASE_COUNT = 64;

/** Redis database numbers reserved for the bootstrap tests of `apps/api` and `apps/worker`. */
export const APP_REDIS_DATABASES = {
  api: REDIS_DATABASE_COUNT - 2,
  worker: REDIS_DATABASE_COUNT - 1,
} as const;

/** Highest Redis database number a test file may reserve for itself (the rest belong to the apps). */
export const MAX_REDIS_DATABASES = APP_REDIS_DATABASES.api - 1;

/** The same Postgres URL, pointing at another database. */
export function withDatabaseName(url: string, name: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

/** The env of a test process: quiet logs, the given backing services, everything else default. */
export function testEnv(services: {
  databaseUrl: string;
  redisUrl: string;
  smtpHost: string;
  smtpPort: number;
}): Record<string, string> {
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: services.databaseUrl,
    REDIS_URL: services.redisUrl,
    SMTP_HOST: services.smtpHost,
    SMTP_PORT: String(services.smtpPort),
    WEB_ORIGIN: 'http://localhost:5173',
    WORKER_QUEUES: 'all',
  };
}

/** The variables each backend app reads, so its bootstrap test starts it with those and nothing else. */
const APP_VARIABLES = {
  api: ['NODE_ENV', 'LOG_LEVEL', 'DATABASE_URL', 'REDIS_URL', 'WEB_ORIGIN'],
  worker: [
    'NODE_ENV',
    'LOG_LEVEL',
    'DATABASE_URL',
    'REDIS_URL',
    'SMTP_HOST',
    'SMTP_PORT',
    'WORKER_QUEUES',
  ],
} as const;

/** The env of one backend app's bootstrap test: `testEnv` limited to the variables that app reads. */
export function appTestEnv(
  app: keyof typeof APP_VARIABLES,
  services: Parameters<typeof testEnv>[0],
): Record<string, string> {
  const all = testEnv(services);
  return Object.fromEntries(APP_VARIABLES[app].map((name) => [name, all[name] as string]));
}
