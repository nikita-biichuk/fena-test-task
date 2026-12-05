import { ZodError, type ZodType } from 'zod';
import type { ConsumerQueue } from '@fena-test-task/shared';
import { apiEnvSchema, cliEnvSchema, workerEnvSchema } from './env.schema';

type NodeEnv = 'development' | 'test' | 'production';
type Env = Record<string, string | undefined>;

/** Thrown when the environment is missing a variable or holds an invalid one. */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/** What the command line scripts read: the database and the mode. */
export class CliConfig {
  readonly nodeEnv: NodeEnv;
  readonly databaseUrl: string;

  constructor(values: { nodeEnv: NodeEnv; databaseUrl: string }) {
    this.nodeEnv = values.nodeEnv;
    this.databaseUrl = values.databaseUrl;
  }

  /** True when `NODE_ENV=production`: JSON logs, no pretty printing. */
  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}

/** What the api and the worker both read: the CLI values plus logging and Redis. */
export class AppConfig extends CliConfig {
  readonly logLevel: string;
  readonly redisUrl: string;

  constructor(values: {
    nodeEnv: NodeEnv;
    databaseUrl: string;
    logLevel: string;
    redisUrl: string;
  }) {
    super(values);
    this.logLevel = values.logLevel;
    this.redisUrl = values.redisUrl;
  }
}

/** Configuration of the HTTP process, read from the environment once at startup. */
export class ApiConfig extends AppConfig {
  readonly port: number;
  readonly webOrigins: readonly string[];
  /** Express `trust proxy` value, so `req.ip` is the client and not the load balancer. */
  readonly trustProxy: boolean | number | string;
  /** Prints each login link to the log as well as emailing it. Local development only. */
  readonly authLogMagicLinks: boolean;

  constructor(
    values: ConstructorParameters<typeof AppConfig>[0] & {
      port: number;
      webOrigins: readonly string[];
      trustProxy: boolean | number | string;
      authLogMagicLinks: boolean;
    },
  ) {
    super(values);
    this.port = values.port;
    this.webOrigins = values.webOrigins;
    this.trustProxy = values.trustProxy;
    this.authLogMagicLinks = values.authLogMagicLinks;
  }
}

/** Configuration of the worker process, read from the environment once at startup. */
export class WorkerConfig extends AppConfig {
  readonly smtp: { readonly host: string; readonly port: number; readonly from: string };
  readonly workerQueues: readonly ConsumerQueue[];

  constructor(
    values: ConstructorParameters<typeof AppConfig>[0] & {
      smtp: { host: string; port: number; from: string };
      workerQueues: readonly ConsumerQueue[];
    },
  ) {
    super(values);
    this.smtp = values.smtp;
    this.workerQueues = values.workerQueues;
  }
}

/** Validates an environment object against the api schema. Throws `ConfigError` naming each bad variable. */
export function loadApiConfig(env: Env): ApiConfig {
  const v = validate(apiEnvSchema, env);
  return new ApiConfig({
    nodeEnv: v.NODE_ENV,
    logLevel: v.LOG_LEVEL,
    databaseUrl: v.DATABASE_URL,
    redisUrl: v.REDIS_URL,
    port: v.PORT,
    webOrigins: v.WEB_ORIGIN,
    trustProxy: v.TRUST_PROXY,
    authLogMagicLinks: v.AUTH_LOG_MAGIC_LINKS,
  });
}

/** Validates an environment object against the worker schema. Needs no `PORT` and no `WEB_ORIGIN`. */
export function loadWorkerConfig(env: Env): WorkerConfig {
  const v = validate(workerEnvSchema, env);
  return new WorkerConfig({
    nodeEnv: v.NODE_ENV,
    logLevel: v.LOG_LEVEL,
    databaseUrl: v.DATABASE_URL,
    redisUrl: v.REDIS_URL,
    smtp: { host: v.SMTP_HOST, port: v.SMTP_PORT, from: v.SMTP_FROM },
    workerQueues: v.WORKER_QUEUES,
  });
}

/** Validates an environment object against the script schema: only `DATABASE_URL` (and `NODE_ENV`). */
export function loadCliConfig(env: Env): CliConfig {
  const v = validate(cliEnvSchema, env);
  return new CliConfig({ nodeEnv: v.NODE_ENV, databaseUrl: v.DATABASE_URL });
}

/** Reads `process.env` for the api. The only place the process environment is read. */
export function loadApiConfigFromProcess(): ApiConfig {
  return loadApiConfig(process.env);
}

/** Reads `process.env` for the worker. */
export function loadWorkerConfigFromProcess(): WorkerConfig {
  return loadWorkerConfig(process.env);
}

/** Reads `process.env` for a command line script. */
export function loadCliConfigFromProcess(): CliConfig {
  return loadCliConfig(process.env);
}

function validate<Schema extends ZodType>(schema: Schema, env: Env): Schema['_output'] {
  const parsed = schema.safeParse(env, { reportInput: true });
  if (!parsed.success) throw new ConfigError(describeProblems(parsed.error));
  return parsed.data;
}

function describeProblems(error: ZodError): string[] {
  return error.issues.map((issue) => {
    const name = issue.path.join('.') || 'environment';
    const missing = issue.code === 'invalid_type' && issue.input === undefined;
    return `${name} ${missing ? 'is required' : issue.message}`;
  });
}
