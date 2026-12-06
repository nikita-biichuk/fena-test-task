import { describe, expect, it } from 'vitest';
import { ConfigError, loadApiConfig, loadCliConfig, loadWorkerConfig } from './app-config';

const VALID = {
  DATABASE_URL: 'postgres://fena_test_task:fena_test_task@localhost:5432/fena_test_task',
  REDIS_URL: 'redis://localhost:6379',
};

type Loader = (env: Record<string, string | undefined>) => unknown;

function problemsOf(
  env: Record<string, string | undefined>,
  load: Loader = loadApiConfig,
): string[] {
  try {
    load(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe('loadApiConfig', () => {
  it('applies defaults for everything except the database and Redis URLs', () => {
    const config = loadApiConfig(VALID);
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(8888);
    expect(config.webOrigins).toEqual(['http://localhost:3000']);
    expect(config.isProduction).toBe(false);
  });

  it('names a missing variable', () => {
    expect(problemsOf({ REDIS_URL: VALID.REDIS_URL })).toEqual(['DATABASE_URL is required']);
    expect(problemsOf({ DATABASE_URL: VALID.DATABASE_URL })).toEqual(['REDIS_URL is required']);
  });

  it('names every invalid variable, not only the first', () => {
    const problems = problemsOf({
      ...VALID,
      DATABASE_URL: 'mysql://nope',
      PORT: 'abc',
      LOG_LEVEL: 'loud',
      WEB_ORIGIN: 'not a url',
    });
    expect(problems.map((p) => p.split(' ')[0]).sort()).toEqual([
      'DATABASE_URL',
      'LOG_LEVEL',
      'PORT',
      'WEB_ORIGIN',
    ]);
  });

  it('rejects an empty value like a missing one', () => {
    expect(problemsOf({ ...VALID, DATABASE_URL: '' })).toHaveLength(1);
  });

  it('puts the variable names in the error message', () => {
    expect(() => loadApiConfig({})).toThrow(/DATABASE_URL is required[\s\S]*REDIS_URL is required/);
  });

  it('ignores the variables only the worker reads', () => {
    const config = loadApiConfig({ ...VALID, WORKER_QUEUES: 'bogus', SMTP_PORT: '0' });
    expect(config.port).toBe(8888);
  });

  it('normalises WEB_ORIGIN to origins and accepts a list', () => {
    const config = loadApiConfig({
      ...VALID,
      WEB_ORIGIN: 'http://a.test/ , https://b.test:8443/path',
    });
    expect(config.webOrigins).toEqual(['http://a.test', 'https://b.test:8443']);
    expect(problemsOf({ ...VALID, WEB_ORIGIN: 'not a url' })[0]).toMatch(/^WEB_ORIGIN /);
  });

  it('parses AUTH_LOG_MAGIC_LINKS as a strict boolean that is off by default', () => {
    expect(loadApiConfig(VALID).authLogMagicLinks).toBe(false);
    expect(loadApiConfig({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'true' }).authLogMagicLinks).toBe(true);
    expect(loadApiConfig({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'false' }).authLogMagicLinks).toBe(
      false,
    );
    expect(problemsOf({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'yes' })[0]).toMatch(
      /^AUTH_LOG_MAGIC_LINKS must be true or false/,
    );
  });

  it('refuses AUTH_LOG_MAGIC_LINKS=true in production and names the variable', () => {
    const production = { ...VALID, NODE_ENV: 'production' };
    expect(problemsOf({ ...production, AUTH_LOG_MAGIC_LINKS: 'true' })).toEqual([
      'AUTH_LOG_MAGIC_LINKS must be false when NODE_ENV is production: it writes login links to the log',
    ]);
    expect(loadApiConfig({ ...production, AUTH_LOG_MAGIC_LINKS: 'false' }).authLogMagicLinks).toBe(
      false,
    );
    expect(loadApiConfig({ ...production }).authLogMagicLinks).toBe(false);
    expect(
      loadApiConfig({ ...VALID, NODE_ENV: 'development', AUTH_LOG_MAGIC_LINKS: 'true' })
        .authLogMagicLinks,
    ).toBe(true);
  });

  it('parses TRUST_PROXY as a hop count, a boolean or an address list, and trusts nothing by default', () => {
    expect(loadApiConfig(VALID).trustProxy).toBe(false);
    expect(loadApiConfig({ ...VALID, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(loadApiConfig({ ...VALID, TRUST_PROXY: 'true' }).trustProxy).toBe(true);
    expect(loadApiConfig({ ...VALID, TRUST_PROXY: 'false' }).trustProxy).toBe(false);
    expect(loadApiConfig({ ...VALID, TRUST_PROXY: 'loopback, 10.0.0.0/8' }).trustProxy).toBe(
      'loopback, 10.0.0.0/8',
    );
    expect(problemsOf({ ...VALID, TRUST_PROXY: '<script>' })[0]).toMatch(/^TRUST_PROXY must be/);
  });
});

const WORKER_QUEUES_ALL = [
  'email',
  'outbox-relay',
  'order-expiry',
  'expiry-sweeper',
  'refunds',
  'refund-sweeper',
  'maintenance-sweeper',
];

describe('loadWorkerConfig', () => {
  it('starts with only the database and Redis URLs, no PORT and no WEB_ORIGIN', () => {
    const config = loadWorkerConfig(VALID);
    expect(config.nodeEnv).toBe('development');
    expect(config.databaseUrl).toBe(VALID.DATABASE_URL);
    expect(config.redisUrl).toBe(VALID.REDIS_URL);
    expect(config.smtp).toEqual({
      host: 'localhost',
      port: 1025,
      from: 'Fena Test Task <no-reply@fena-test-task.local>',
    });
    expect(config.workerQueues).toEqual(WORKER_QUEUES_ALL);
    expect(config).not.toHaveProperty('port');
    expect(config).not.toHaveProperty('webOrigins');
  });

  it('does not read the variables only the api reads', () => {
    expect(() =>
      loadWorkerConfig({ ...VALID, PORT: 'abc', WEB_ORIGIN: 'not a url', TRUST_PROXY: '<script>' }),
    ).not.toThrow();
  });

  it('names a missing worker variable', () => {
    expect(problemsOf({ REDIS_URL: VALID.REDIS_URL }, loadWorkerConfig)).toEqual([
      'DATABASE_URL is required',
    ]);
    expect(problemsOf({ DATABASE_URL: VALID.DATABASE_URL }, loadWorkerConfig)).toEqual([
      'REDIS_URL is required',
    ]);
    expect(() => loadWorkerConfig({})).toThrow(
      /DATABASE_URL is required[\s\S]*REDIS_URL is required/,
    );
  });

  it('names an invalid SMTP variable', () => {
    expect(problemsOf({ ...VALID, SMTP_PORT: '0' }, loadWorkerConfig)[0]).toMatch(/^SMTP_PORT /);
  });

  it('parses WORKER_QUEUES', () => {
    expect(loadWorkerConfig({ ...VALID, WORKER_QUEUES: 'email' }).workerQueues).toEqual(['email']);
    expect(loadWorkerConfig({ ...VALID, WORKER_QUEUES: 'all' }).workerQueues).toEqual([
      'email',
      'outbox-relay',
      'order-expiry',
      'expiry-sweeper',
      'refunds',
      'refund-sweeper',
      'maintenance-sweeper',
    ]);
    expect(problemsOf({ ...VALID, WORKER_QUEUES: 'email,nope' }, loadWorkerConfig)[0]).toMatch(
      /^WORKER_QUEUES unknown queue nope/,
    );
    expect(problemsOf({ ...VALID, WORKER_QUEUES: 'all,email' }, loadWorkerConfig)[0]).toMatch(
      /^WORKER_QUEUES must be/,
    );
  });
});

describe('loadCliConfig', () => {
  it('needs only the database URL', () => {
    const config = loadCliConfig({ DATABASE_URL: VALID.DATABASE_URL });
    expect(config.databaseUrl).toBe(VALID.DATABASE_URL);
    expect(config.isProduction).toBe(false);
    expect(loadCliConfig({ ...VALID, NODE_ENV: 'production' }).isProduction).toBe(true);
  });

  it('names a missing or invalid variable', () => {
    expect(problemsOf({}, loadCliConfig)).toEqual(['DATABASE_URL is required']);
    expect(problemsOf({ DATABASE_URL: 'mysql://nope' }, loadCliConfig)[0]).toMatch(
      /^DATABASE_URL must be a postgres/,
    );
  });
});
