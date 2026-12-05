/** Callers branch on the stable `code` and never on message text. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds: number | null = null,
    /** For extension members such as the fresh `quote` of a 409. */
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';

export const ADMIN_SESSION_ENDED_MESSAGE = 'Your admin session ended. Log in again.';

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests, try again in a moment.';

/** Whichever limit it came from. */
export function isRateLimited(error: unknown): error is ApiError {
  return isApiError(error) && error.status === 429;
}

/**
 * A wait of a few seconds is "a moment"; a long strict limit (login links, 15 minutes) says how
 * many minutes, from the `Retry-After` header.
 */
export function rateLimitedMessage(error: ApiError): string {
  const seconds = error.retryAfterSeconds;
  if (seconds !== null && seconds > 90) {
    return `Too many requests, try again in ${Math.ceil(seconds / 60)} minutes.`;
  }
  return TOO_MANY_REQUESTS_MESSAGE;
}

/**
 * The failures every admin action shares: too many requests (429), the session ended (401 or 403),
 * the record is gone (404, when the page names it in `notFound`), the server was unreachable, or
 * anything else unexpected. Call it last, after the checks that are specific to one page.
 */
export function commonApiErrorMessage(error: unknown, options: { notFound?: string } = {}): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return ADMIN_SESSION_ENDED_MESSAGE;
  }
  if (options.notFound && isApiError(error) && error.status === 404) return options.notFound;
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  return 'Something went wrong on our side. Try again in a moment.';
}
