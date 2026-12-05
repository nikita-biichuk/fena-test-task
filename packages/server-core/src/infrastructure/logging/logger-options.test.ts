import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { loadApiConfig } from '../config';
import { buildLoggerParams } from './logger-options';
import { RequestContext } from './request-context/request-context';
import { ensureRequestId, isValidRequestId } from './request-context/request-id';

const config = loadApiConfig({
  DATABASE_URL: 'postgres://x:x@localhost/x',
  REDIS_URL: 'redis://localhost:6379',
  LOG_LEVEL: 'info',
});

function capture(): { lines: () => Record<string, unknown>[]; stream: Writable } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    },
  });
  return {
    stream,
    lines: () =>
      chunks
        .join('')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l)),
  };
}

function loggerFor(stream: Writable): pino.Logger {
  const [options] = buildLoggerParams(config, stream).pinoHttp as [pino.LoggerOptions, unknown];
  return pino(options, stream);
}

describe('log redaction', () => {
  it('redacts emails, tokens and cookies, at the top and nested', () => {
    const { stream, lines } = capture();
    loggerFor(stream).info(
      {
        email: 'a@example.com',
        token: 'secret-token',
        customer: { email: 'b@example.com', password: 'hunter2' },
        req: { headers: { cookie: 'session=abc', authorization: 'Bearer xyz', accept: 'json' } },
        res: { headers: { 'set-cookie': 'session=abc' } },
        link: 'https://x.test/login?token=abc',
        nested: { deeper: { email: 'c@example.com' } },
      },
      'hello',
    );
    const [line] = lines();
    const text = JSON.stringify(line);
    expect(text).not.toMatch(/example\.com|secret-token|hunter2|session=abc|Bearer|token=abc/);
    expect(line).toMatchObject({ msg: 'hello', email: '[Redacted]', token: '[Redacted]' });
    // The request serializer drops headers altogether, so cookies never reach a line.
    expect((line as { req: Record<string, unknown> }).req).not.toHaveProperty('headers');
  });

  it('scrubs an email address inside a message string', () => {
    const { stream, lines } = capture();
    loggerFor(stream).warn('Job failed: 550 <user@example.com>: Recipient address rejected');
    const [line] = lines();
    expect(JSON.stringify(line)).not.toContain('user@example.com');
    expect(line).toMatchObject({ msg: 'Job failed: 550 [email]: Recipient address rejected' });
  });

  it('adds the request id of the current request or job to every line', () => {
    const { stream, lines } = capture();
    const logger = loggerFor(stream);
    RequestContext.run('req-id-12345', () => logger.info('inside'));
    logger.info('outside');
    const [inside, outside] = lines();
    expect(inside).toMatchObject({ requestId: 'req-id-12345' });
    expect(outside).not.toHaveProperty('requestId');
  });
});

describe('request ids', () => {
  it('accepts plain ids and rejects unsafe ones', () => {
    expect(isValidRequestId('0b6f5c1e-8d1a-4c1f-9d55-3f1a2b3c4d5e')).toBe(true);
    expect(isValidRequestId('abc_DEF-123.456')).toBe(true);
    for (const bad of [
      '',
      'short',
      'has space in it',
      'new\nline-id-123',
      'x'.repeat(129),
      '<script>alert(1)</script>',
    ]) {
      expect(isValidRequestId(bad)).toBe(false);
    }
  });

  it('keeps a valid incoming id, replaces an invalid one, and settles it once', () => {
    const headers: Record<string, string> = {};
    const res = { setHeader: (name: string, value: string) => (headers[name] = value) };
    const valid = { headers: { 'x-request-id': 'client-id-12345' } };
    expect(ensureRequestId(valid as never, res as never)).toBe('client-id-12345');
    expect(ensureRequestId(valid as never, res as never)).toBe('client-id-12345');

    const invalid = { headers: { 'x-request-id': 'bad id' } };
    const generated = ensureRequestId(invalid as never, res as never);
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);
    expect(headers['x-request-id']).toBe(generated);
  });
});

describe('log format by environment', () => {
  const env = { DATABASE_URL: 'postgres://x:x@localhost/x', REDIS_URL: 'redis://localhost:6379' };
  const transportOf = (nodeEnv: string): unknown => {
    const params = buildLoggerParams(loadApiConfig({ ...env, NODE_ENV: nodeEnv }));
    return (params.pinoHttp as pino.LoggerOptions).transport;
  };

  it('prints JSON in production and test, and pretty lines in development', () => {
    expect(transportOf('production')).toBeUndefined();
    expect(transportOf('test')).toBeUndefined();
    expect(transportOf('development')).toEqual({ target: 'pino-pretty' });
  });
});
