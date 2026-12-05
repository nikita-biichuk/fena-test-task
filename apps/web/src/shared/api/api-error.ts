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

/** What to tell someone whose request never got an answer. */
export const NETWORK_ERROR_MESSAGE =
  'We could not reach the server. Check your connection and try again.';

/** What to tell an admin whose session ended (401 or 403). */
export const ADMIN_SESSION_ENDED_MESSAGE = 'Your admin session ended. Log in again.';

/** What to tell anyone who got a 429: the general limit (or a strict one) has been reached. */
export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests, try again in a moment.';

/** True when `error` is a 429 from the API, whichever limit it came from. */
export function isRateLimited(error: unknown): error is ApiError {
  return isApiError(error) && error.status === 429;
}

/**
 * The one message for a 429, wherever it shows. A wait of a few seconds is "a moment"; a long
 * strict limit (login links, 15 minutes) says how many minutes, from the `Retry-After` header.
 */
export function rateLimitedMessage(error: ApiError): string {
  const seconds = error.retryAfterSeconds;
  if (seconds !== null && seconds > 90) {
    return `Too many requests, try again in ${Math.ceil(seconds / 60)} minutes.`;
  }
  return TOO_MANY_REQUESTS_MESSAGE;
}

/**
 * What to tell an admin for the failures every admin action shares: too many requests (429), the session ended (401 or
 * 403), the record is gone (404, when the page names it in `notFound`, such as "This coupon no
 * longer exists."), the server was unreachable, or anything else unexpected. Call it last, after
 * the checks that are specific to one page.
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
