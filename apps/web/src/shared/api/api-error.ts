import type { ProblemDetails } from '@fena-test-task/shared';

/**
 * A failed API call. Carries the problem details body when the server sent one, so callers can
 * branch on the stable `code` and never on message text.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly problem: ProblemDetails | null = null,
    /** Seconds from the `Retry-After` header of a 429, when present. */
    readonly retryAfterSeconds: number | null = null,
    /** The whole problem body, for extension members such as the fresh `quote` of a 409. */
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** True when `error` is an `ApiError`, optionally with this code. */
export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}
