import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DestinationStream } from 'pino';
import type { Params } from 'nestjs-pino';
import type { Options } from 'pino-http';
import type { AppConfig } from '../config';
import { RequestContext } from './request-context/request-context';
import { ensureRequestId } from './request-context/request-id';
import { scrubEmails } from './scrub';

// Property names that never reach a log line. Matching is by key, at the top level and up to
// three levels down, so `{ user: { email } }` and `{ req: { headers: { cookie } } }` both hit.
const SENSITIVE_KEYS = [
  'email',
  'token',
  'password',
  'secret',
  'cookie',
  'authorization',
  'link',
  'bodyHtml',
  'bodyText',
];

/** Pino redact paths for emails, tokens and cookies. */
export const REDACT_PATHS: string[] = [
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`, `*.*.*.${key}`]),
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
];

/** Builds the nestjs-pino options: JSON in production, pretty in development, redacted always. */
export function buildLoggerParams(config: AppConfig, destination?: DestinationStream): Params {
  const options: Options = {
    level: config.logLevel,
    redact: { paths: REDACT_PATHS, censor: '[Redacted]' },
    // Adds the request ID to every line, from the current request or job. A request log line
    // written after the response (outside the request context) falls back to its own req.id.
    mixin: (mergeObject: { req?: { id?: unknown } }) => ({
      requestId: RequestContext.requestId() ?? mergeObject.req?.id,
    }),
    // Backstop for key based redaction: an email inside a message string is scrubbed too.
    hooks: {
      logMethod(args, method) {
        return method.apply(
          this,
          args.map((arg) => (typeof arg === 'string' ? scrubEmails(arg) : arg)) as Parameters<
            typeof method
          >,
        );
      },
    },
    genReqId: (req: IncomingMessage, res: ServerResponse) => ensureRequestId(req, res),
    // Log only what is safe: no headers (cookies) and no query string (tokens).
    serializers: {
      req: (req: { id?: unknown; method?: string; url?: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url?.split('?')[0],
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url?.startsWith('/api/health') === true },
    // Pretty printing runs in a worker thread, only in development. Tests pass their own stream.
    transport:
      config.nodeEnv === 'development' && !destination ? { target: 'pino-pretty' } : undefined,
  };
  return { pinoHttp: destination ? [options, destination] : options };
}
