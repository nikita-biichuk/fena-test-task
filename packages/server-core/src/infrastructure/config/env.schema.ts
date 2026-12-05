import { z } from 'zod';
import { CONSUMER_QUEUES, type ConsumerQueue } from '@fena-test-task/shared';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const databaseUrl = z.url({ protocol: /^postgres(?:ql)?$/, error: 'must be a postgres:// URL' });
const redisUrl = z.url({ protocol: /^rediss?$/, error: 'must be a redis:// or rediss:// URL' });

/** WORKER_QUEUES: `all`, or a comma separated list of consumer queue names. */
const workerQueues = z
  .string()
  .default('all')
  .transform((value, context): ConsumerQueue[] => {
    const names = value
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    if (names.length === 0 || (names.includes('all') && names.length > 1)) {
      context.addIssue({
        code: 'custom',
        message: `must be "all" or a list of: ${CONSUMER_QUEUES.join(', ')}`,
      });
      return z.NEVER;
    }
    if (names[0] === 'all') return [...CONSUMER_QUEUES];
    const unknown = names.filter((name) => !(CONSUMER_QUEUES as readonly string[]).includes(name));
    if (unknown.length > 0) {
      context.addIssue({
        code: 'custom',
        message: `unknown queue ${unknown.join(', ')}; use "all" or a list of: ${CONSUMER_QUEUES.join(', ')}`,
      });
      return z.NEVER;
    }
    return [...new Set(names)] as ConsumerQueue[];
  });

/** WEB_ORIGIN: one or more comma separated browser origins. */
const webOrigins = z
  .string()
  .default('http://localhost:3000')
  .transform((value, context): string[] => {
    const origins: string[] = [];
    for (const part of value.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        origins.push(new URL(trimmed).origin);
      } catch {
        context.addIssue({ code: 'custom', message: `"${trimmed}" is not a valid origin URL` });
        return z.NEVER;
      }
    }
    if (origins.length === 0) {
      context.addIssue({ code: 'custom', message: 'needs at least one origin' });
      return z.NEVER;
    }
    return origins;
  });

/**
 * TRUST_PROXY: how many proxy hops sit in front of the api (a number), `true`/`false`, or an
 * Express list of trusted addresses (`loopback`, CIDRs). Unset means no proxy is trusted.
 */
const trustProxy = z
  .string()
  .optional()
  .transform((value, context): boolean | number | string => {
    const trimmed = value?.trim() ?? '';
    if (trimmed === '' || trimmed === 'false') return false;
    if (trimmed === 'true') return true;
    if (/^\d+$/.test(trimmed)) return Number(trimmed);
    if (/^[\w.:/, -]+$/.test(trimmed)) return trimmed;
    context.addIssue({
      code: 'custom',
      message: 'must be a hop count, true, false, or a comma separated list of addresses or CIDRs',
    });
    return z.NEVER;
  });

/** AUTH_LOG_MAGIC_LINKS: `true` also prints each login link to the API log. For local development. */
const logMagicLinks = z
  .enum(['true', 'false'], { error: 'must be true or false' })
  .default('false')
  .transform((value) => value === 'true');

/** Shared piece: the runtime mode and the log level. */
const loggingEnv = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
};

/** Shared piece: Postgres. */
const databaseEnv = { DATABASE_URL: databaseUrl };

/** Shared piece: Redis (BullMQ and rate limits). */
const redisEnv = { REDIS_URL: redisUrl };

/** Shared piece: the SMTP server the worker sends email through. */
const smtpEnv = {
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(1025),
  SMTP_FROM: z.string().min(3).default('Fena Test Task <no-reply@fena-test-task.local>'),
};

/** What the HTTP process reads: no SMTP and no queue list, it never sends email or runs a consumer. */
export const apiEnvSchema = z.object({
  ...loggingEnv,
  ...databaseEnv,
  ...redisEnv,
  PORT: z.coerce.number().int().min(1).max(65_535).default(8888),
  WEB_ORIGIN: webOrigins,
  TRUST_PROXY: trustProxy,
  AUTH_LOG_MAGIC_LINKS: logMagicLinks,
});

/** What the worker reads: no HTTP port and no browser origin. */
export const workerEnvSchema = z.object({
  ...loggingEnv,
  ...databaseEnv,
  ...redisEnv,
  ...smtpEnv,
  WORKER_QUEUES: workerQueues,
});

/** What the database and email scripts read: the database and the mode (`db:reset` refuses production). */
export const cliEnvSchema = z.object({
  NODE_ENV: loggingEnv.NODE_ENV,
  ...databaseEnv,
});
