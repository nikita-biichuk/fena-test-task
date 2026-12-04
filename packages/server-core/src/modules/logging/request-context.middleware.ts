import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { RequestContext } from './request-context';
import { ensureRequestId } from './request-id';

/** Starts the request's context so every later log line, audit row and job carries its ID. */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void {
    const id = ensureRequestId(req, res);
    RequestContext.run(id, () => next());
  }
}
