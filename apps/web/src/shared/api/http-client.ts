import { problemDetailsSchema } from '@fena-test-task/shared';
import { apiBaseUrl } from '@/shared/config';
import { ApiError } from './api-error';

interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Validates the response body. Reads of known contracts always pass the schema from `@fena-test-task/shared`. */
  parse?: (data: unknown) => T;
  signal?: AbortSignal;
  /** Extra request headers, such as the private order token. */
  headers?: Record<string, string>;
}

/**
 * The one HTTP client of the web app and the only place that calls `fetch`. Sends and reads
 * JSON, relies on the same origin session cookie, and turns every failure into an `ApiError`.
 */
export async function apiRequest<T = void>(
  path: string,
  options: RequestOptions<T> = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json, application/problem+json',
        ...options.headers,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached.');
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json();
  return options.parse ? options.parse(data) : (data as T);
}

async function toApiError(response: Response): Promise<ApiError> {
  const retryAfter = Number(response.headers.get('Retry-After'));
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON (a proxy error page, for example): fall through to a generic error.
  }
  const problem = problemDetailsSchema.safeParse(body);
  if (problem.success) {
    return new ApiError(
      response.status,
      problem.data.code,
      problem.data.detail,
      problem.data,
      retryAfterSeconds,
      body as Record<string, unknown>,
    );
  }
  return new ApiError(
    response.status,
    response.status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST',
    'Something went wrong. Try again.',
    null,
    retryAfterSeconds,
  );
}
