import { STATUS_CODES } from 'node:http';
import { ArgumentsHost, Catch, HttpException, Logger, type ExceptionFilter } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';
import type { ProblemDetails, ProblemFieldError } from '@fena-test-task/shared';
import { RequestContext } from '../logging';
import { DomainError, RateLimitedError, ValidationError } from './domain-errors';
import { zodFieldErrors } from './zod-field-errors';

const HTTP_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE',
  429: 'RATE_LIMITED',
  503: 'DEPENDENCY_UNAVAILABLE',
};

/** The few members of the Express request this filter reads. */
interface HttpRequest {
  originalUrl?: string;
}

/** The few members of the Express response this filter uses. */
interface HttpResponse {
  headersSent: boolean;
  setHeader(name: string, value: string | number): unknown;
  status(code: number): HttpResponse;
  type(contentType: string): HttpResponse;
  json(body: unknown): void;
}

const INTERNAL_DETAIL = 'An unexpected error occurred.';

/** Turns every thrown error into one RFC 9457 `application/problem+json` response. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') throw exception;
    const http = host.switchToHttp();
    const request = http.getRequest<HttpRequest>();
    const response = http.getResponse<HttpResponse>();

    const { problem, extensions } = this.toProblem(exception, request);
    if (exception instanceof DomainError) {
      // Thrown on purpose, so no stack is needed. A 5xx still deserves a log line.
      if (problem.status >= 500) this.logger.warn(`${exception.code}: ${exception.message}`);
    } else if (problem.status >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
      );
    }

    if (response.headersSent) return;
    if (exception instanceof RateLimitedError) {
      response.setHeader('Retry-After', Math.max(1, exception.retryAfterSeconds));
    }
    response
      .status(problem.status)
      .type('application/problem+json')
      .json({ ...extensions, ...problem });
  }

  private toProblem(
    exception: unknown,
    request: HttpRequest,
  ): { problem: ProblemDetails; extensions: Record<string, unknown> } {
    const base = {
      instance: request.originalUrl?.split('?')[0],
      requestId: RequestContext.requestId(),
    };

    if (exception instanceof ValidationError) {
      return this.build(400, 'VALIDATION_FAILED', exception.message, base, {}, exception.errors);
    }
    if (exception instanceof DomainError) {
      return this.build(
        exception.status,
        exception.code,
        exception.message,
        base,
        exception.extensions,
      );
    }
    if (exception instanceof ZodValidationException) {
      return this.build(
        400,
        'VALIDATION_FAILED',
        'The request has invalid fields.',
        base,
        {},
        zodFieldErrors(exception.getZodError()),
      );
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = HTTP_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST');
      const detail = status >= 500 ? INTERNAL_DETAIL : httpExceptionMessage(exception);
      return this.build(status, code, detail, base);
    }
    // Body parser errors (an oversized or malformed body) are plain errors with a status, and
    // set `expose` for client errors. Any other thrown object with a 4xx status is a server bug.
    const status = statusOf(exception);
    if (status !== undefined && status >= 400 && status < 500 && isExposed(exception)) {
      const code = HTTP_CODES[status] ?? 'BAD_REQUEST';
      return this.build(status, code, STATUS_CODES[status] ?? 'Bad request', base);
    }
    // Anything else is unexpected: never leak its message or stack.
    return this.build(500, 'INTERNAL_ERROR', INTERNAL_DETAIL, base);
  }

  private build(
    status: number,
    code: string,
    detail: string,
    base: { instance: string | undefined; requestId: string | undefined },
    extensions: Record<string, unknown> = {},
    errors?: ProblemFieldError[],
  ): { problem: ProblemDetails; extensions: Record<string, unknown> } {
    const problem: ProblemDetails = {
      type: `urn:fena-test-task:problem:${code.toLowerCase().replaceAll('_', '-')}`,
      title: STATUS_CODES[status] ?? 'Error',
      status,
      detail,
      code,
      ...(base.instance ? { instance: base.instance } : {}),
      ...(base.requestId ? { requestId: base.requestId } : {}),
      ...(errors ? { errors } : {}),
    };
    return { problem, extensions };
  }
}

function isExposed(exception: unknown): boolean {
  return (exception as { expose?: unknown }).expose === true;
}

function statusOf(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const candidate =
    (exception as { status?: unknown; statusCode?: unknown }).status ??
    (exception as { statusCode?: unknown }).statusCode;
  return typeof candidate === 'number' ? candidate : undefined;
}

function httpExceptionMessage(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) return message.join('; ');
  return exception.message;
}
