/**
 * A failed API call. Carries the problem details body when the server sent one, so callers can
 * branch on the stable `code` and never on message text.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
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

/**
 * What to tell an admin for the failures every admin action shares: the session ended (401 or
 * 403), the server was unreachable, or anything else unexpected. Call it last, after the checks
 * that are specific to one page.
 */
export function commonApiErrorMessage(error: unknown): string {
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return 'Your admin session ended. Log in again.';
  }
  if (isApiError(error, 'NETWORK_ERROR')) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  return 'Something went wrong on our side. Try again in a moment.';
}
