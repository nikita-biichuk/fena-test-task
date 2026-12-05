import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './app-config';

const VALID = {
  DATABASE_URL: 'postgres://fena_test_task:fena_test_task@localhost:5432/fena_test_task',
  REDIS_URL: 'redis://localhost:6379',
};

function problemsOf(env: Record<string, string | undefined>): string[] {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe('loadConfig', () => {
  it('applies defaults for everything except the database and Redis URLs', () => {
    const config = loadConfig(VALID);
    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.smtp).toEqual({
      host: 'localhost',
      port: 1025,
      from: 'Fena Test Task <no-reply@fena-test-task.local>',
    });
    expect(config.webOrigins).toEqual(['http://localhost:5173']);
    expect(config.workerQueues).toEqual([
      'email',
      'outbox-relay',
      'order-expiry',
      'expiry-sweeper',
      'refunds',
      'refund-sweeper',
    ]);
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
      SMTP_PORT: '0',
    });
    expect(problems.map((p) => p.split(' ')[0]).sort()).toEqual([
      'DATABASE_URL',
      'LOG_LEVEL',
      'PORT',
      'SMTP_PORT',
    ]);
  });

  it('rejects an empty value like a missing one', () => {
    expect(problemsOf({ ...VALID, DATABASE_URL: '' })).toHaveLength(1);
  });

  it('puts the variable names in the error message', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL is required[\s\S]*REDIS_URL is required/);
  });

  it('parses WORKER_QUEUES', () => {
    expect(loadConfig({ ...VALID, WORKER_QUEUES: 'email' }).workerQueues).toEqual(['email']);
    expect(loadConfig({ ...VALID, WORKER_QUEUES: 'all' }).workerQueues).toEqual([
      'email',
      'outbox-relay',
      'order-expiry',
      'expiry-sweeper',
      'refunds',
      'refund-sweeper',
    ]);
    expect(problemsOf({ ...VALID, WORKER_QUEUES: 'email,nope' })[0]).toMatch(
      /^WORKER_QUEUES unknown queue nope/,
    );
    expect(problemsOf({ ...VALID, WORKER_QUEUES: 'all,email' })[0]).toMatch(
      /^WORKER_QUEUES must be/,
    );
  });

  it('normalises WEB_ORIGIN to origins and accepts a list', () => {
    const config = loadConfig({
      ...VALID,
      WEB_ORIGIN: 'http://a.test/ , https://b.test:8443/path',
    });
    expect(config.webOrigins).toEqual(['http://a.test', 'https://b.test:8443']);
    expect(problemsOf({ ...VALID, WEB_ORIGIN: 'not a url' })[0]).toMatch(/^WEB_ORIGIN /);
  });

  it('parses AUTH_LOG_MAGIC_LINKS as a strict boolean that is off by default', () => {
    expect(loadConfig(VALID).authLogMagicLinks).toBe(false);
    expect(loadConfig({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'true' }).authLogMagicLinks).toBe(true);
    expect(loadConfig({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'false' }).authLogMagicLinks).toBe(false);
    expect(problemsOf({ ...VALID, AUTH_LOG_MAGIC_LINKS: 'yes' })[0]).toMatch(
      /^AUTH_LOG_MAGIC_LINKS must be true or false/,
    );
  });

  it('parses TRUST_PROXY as a hop count, a boolean or an address list, and trusts nothing by default', () => {
    expect(loadConfig(VALID).trustProxy).toBe(false);
    expect(loadConfig({ ...VALID, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(loadConfig({ ...VALID, TRUST_PROXY: 'true' }).trustProxy).toBe(true);
    expect(loadConfig({ ...VALID, TRUST_PROXY: 'false' }).trustProxy).toBe(false);
    expect(loadConfig({ ...VALID, TRUST_PROXY: 'loopback, 10.0.0.0/8' }).trustProxy).toBe(
      'loopback, 10.0.0.0/8',
    );
    expect(problemsOf({ ...VALID, TRUST_PROXY: '<script>' })[0]).toMatch(/^TRUST_PROXY must be/);
  });
});
