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

export const SERVER_ERROR_MESSAGE = 'Something went wrong on our side. Try again in a moment.';

export const ADMIN_SESSION_ENDED_MESSAGE = 'Your admin session ended. Log in again.';

export const TOO_MANY_REQUESTS_MESSAGE = 'Too many requests, try again in a moment.';

/** Whichever limit it came from. */
export function isRateLimited(error: unknown): error is ApiError {
  return isApiError(error) && error.status === 429;
}

/** The 429 text: "a moment" for a short wait, else the minutes from `Retry-After`. */
export function rateLimitedMessage(error: ApiError): string {
  const seconds = error.retryAfterSeconds;
  if (seconds !== null && seconds > 90) {
    return `Too many requests, try again in ${Math.ceil(seconds / 60)} minutes.`;
  }
  return TOO_MANY_REQUESTS_MESSAGE;
}

/** The message for failures every admin action shares. */
export function commonApiErrorMessage(error: unknown, options: { notFound?: string } = {}): string {
  if (isRateLimited(error)) return rateLimitedMessage(error);
  if (isApiError(error) && (error.status === 401 || error.status === 403)) {
    return ADMIN_SESSION_ENDED_MESSAGE;
  }
  if (options.notFound && isApiError(error) && error.status === 404) return options.notFound;
  if (isApiError(error, 'NETWORK_ERROR')) {
    return NETWORK_ERROR_MESSAGE;
  }
  return SERVER_ERROR_MESSAGE;
}
