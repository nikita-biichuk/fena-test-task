import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

// Letters, digits, dot, dash, underscore. Anything else (spaces, newlines, huge values) is not
// trusted, because the ID ends up in logs and response headers.
const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

type RequestWithId = IncomingMessage & { id?: string | number | object };

/** True when an incoming `x-request-id` value is safe to reuse. */
export function isValidRequestId(value: unknown): value is string {
  return typeof value === 'string' && VALID_REQUEST_ID.test(value);
}

/**
 * Settles the request ID once per request: the incoming header if valid, else a new UUID.
 * It also sets the response header. Safe to call from several middlewares, the first call wins.
 */
export function ensureRequestId(req: RequestWithId, res: ServerResponse): string {
  if (typeof req.id === 'string' && req.id) return req.id;
  const incoming = req.headers[REQUEST_ID_HEADER];
  const id = isValidRequestId(incoming) ? incoming : randomUUID();
  req.id = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}
