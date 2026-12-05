import { ZodError } from 'zod';
import type { ConsumerQueue } from '@fena-test-task/shared';
import { envSchema } from './env.schema';

/** Thrown when the environment is missing a variable or holds an invalid one. */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/** Validated configuration, read from the environment once at startup and injected everywhere. */
export class AppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly logLevel: string;
  readonly databaseUrl: string;
  readonly redisUrl: string;
  readonly smtp: { readonly host: string; readonly port: number; readonly from: string };
  readonly webOrigins: readonly string[];
  readonly workerQueues: readonly ConsumerQueue[];
  /** Express `trust proxy` value, so `req.ip` is the client and not the load balancer. */
  readonly trustProxy: boolean | number | string;
  /** Prints each login link to the log as well as emailing it. Local development only. */
  readonly authLogMagicLinks: boolean;

  constructor(values: {
    nodeEnv: 'development' | 'test' | 'production';
    port: number;
    logLevel: string;
    databaseUrl: string;
    redisUrl: string;
    smtp: { host: string; port: number; from: string };
    webOrigins: readonly string[];
    workerQueues: readonly ConsumerQueue[];
    trustProxy: boolean | number | string;
    authLogMagicLinks: boolean;
  }) {
    this.nodeEnv = values.nodeEnv;
    this.port = values.port;
    this.logLevel = values.logLevel;
    this.databaseUrl = values.databaseUrl;
    this.redisUrl = values.redisUrl;
    this.smtp = values.smtp;
    this.webOrigins = values.webOrigins;
    this.workerQueues = values.workerQueues;
    this.trustProxy = values.trustProxy;
    this.authLogMagicLinks = values.authLogMagicLinks;
  }

  /** True when `NODE_ENV=production`: JSON logs, no pretty printing. */
  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}

/** Validates an environment object and returns the config. Throws `ConfigError` naming each bad variable. */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const parsed = envSchema.safeParse(env, { reportInput: true });
  if (!parsed.success) throw new ConfigError(describeProblems(parsed.error));
  const values = parsed.data;
  return new AppConfig({
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    logLevel: values.LOG_LEVEL,
    databaseUrl: values.DATABASE_URL,
    redisUrl: values.REDIS_URL,
    smtp: { host: values.SMTP_HOST, port: values.SMTP_PORT, from: values.SMTP_FROM },
    webOrigins: values.WEB_ORIGIN,
    workerQueues: values.WORKER_QUEUES,
    trustProxy: values.TRUST_PROXY,
    authLogMagicLinks: values.AUTH_LOG_MAGIC_LINKS,
  });
}

/** Reads and validates `process.env`. The only place the process environment is read. */
export function loadConfigFromProcess(): AppConfig {
  return loadConfig(process.env);
}

function describeProblems(error: ZodError): string[] {
  return error.issues.map((issue) => {
    const name = issue.path.join('.') || 'environment';
    const missing = issue.code === 'invalid_type' && issue.input === undefined;
    return `${name} ${missing ? 'is required' : issue.message}`;
  });
}
